import { FastifyInstance } from "fastify";
import { z } from "zod";
import { parse as parseCsv } from "csv-parse/sync";
import { requireAuth } from "../lib/auth-guard";
import { recordAuditEvent } from "../lib/audit";
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";

const MAX_PREVIEW_ROWS = 50;
const allowedExtensions = new Set([".csv"]);

type UploadMeta = {
  originalFilename: string;
  storedName: string;
  extension: string;
};

function getUploadDir(app: FastifyInstance) {
  return path.resolve(process.cwd(), app.config.uploadDir);
}

function ensureUploadsDir(dir: string) {
  return fs.mkdir(dir, { recursive: true });
}

async function saveUploadMeta(dir: string, uploadId: string, meta: UploadMeta) {
  const metaPath = path.join(dir, `${uploadId}.json`);
  await fs.writeFile(metaPath, JSON.stringify(meta, null, 2));
}

async function readUploadMeta(dir: string, uploadId: string) {
  const metaPath = path.join(dir, `${uploadId}.json`);
  const raw = await fs.readFile(metaPath, "utf-8");
  return JSON.parse(raw) as UploadMeta;
}

async function computeFileHash(buffer: Buffer) {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

export async function registerInvestingRoutes(app: FastifyInstance) {
  app.post(
    "/accounts/:id/holdings/preview",
    { preHandler: requireAuth },
    async (request, reply) => {
      const params = z.object({ id: z.string().uuid() }).parse(request.params);
      const userId = request.session.userId as string;

      const account = await app.db.query(
        "SELECT id, account_type FROM accounts WHERE id = $1 AND user_id = $2",
        [params.id, userId]
      );
      if (account.rows.length === 0) {
        return reply.code(404).send({ error: "Account not found" });
      }
      if (account.rows[0].account_type !== "brokerage") {
        return reply.code(400).send({ error: "Holdings import requires a brokerage account" });
      }

      const data = await request.file();
      if (!data) {
        return reply.code(400).send({ error: "File is required" });
      }

      const filename = data.filename ?? "upload";
      const extension = path.extname(filename).toLowerCase();
      if (!allowedExtensions.has(extension)) {
        return reply.code(400).send({ error: "Unsupported file type" });
      }

      const uploadDir = getUploadDir(app);
      await ensureUploadsDir(uploadDir);

      const uploadId = crypto.randomUUID();
      const storedName = `${uploadId}${extension}`;
      const storedPath = path.join(uploadDir, storedName);

      const fileBuffer = await data.toBuffer();
      await fs.writeFile(storedPath, fileBuffer);
      await saveUploadMeta(uploadDir, uploadId, {
        originalFilename: filename,
        storedName,
        extension,
      });

      const records = parseCsv(fileBuffer, {
        columns: true,
        skip_empty_lines: true,
        relax_column_count: true,
      });

      const preview = records.slice(0, MAX_PREVIEW_ROWS);
      const columns = preview.length > 0 ? Object.keys(preview[0]) : [];

      return reply.send({
        uploadId,
        accountId: params.id,
        filename,
        detectedType: "holdings_csv",
        columns,
        rows: preview,
        warnings: [],
      });
    }
  );

  app.post(
    "/accounts/:id/holdings/commit",
    { preHandler: requireAuth },
    async (request, reply) => {
      const params = z.object({ id: z.string().uuid() }).parse(request.params);
      const body = z.object({ uploadId: z.string().uuid() }).parse(request.body);
      const userId = request.session.userId as string;

      const account = await app.db.query(
        "SELECT id, account_type FROM accounts WHERE id = $1 AND user_id = $2",
        [params.id, userId]
      );
      if (account.rows.length === 0) {
        return reply.code(404).send({ error: "Account not found" });
      }
      if (account.rows[0].account_type !== "brokerage") {
        return reply.code(400).send({ error: "Holdings import requires a brokerage account" });
      }

      const uploadDir = getUploadDir(app);
      let meta: UploadMeta;
      try {
        meta = await readUploadMeta(uploadDir, body.uploadId);
      } catch (err) {
        return reply.code(404).send({ error: "Upload not found" });
      }

      const storedPath = path.join(uploadDir, meta.storedName);
      const fileBuffer = await fs.readFile(storedPath);
      const fileHash = await computeFileHash(fileBuffer);

      const insert = await app.db.query(
        `INSERT INTO import_batches
          (account_id, source_type, original_filename, storage_path, file_hash, status)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING *`,
        [
          params.id,
          "holdings_csv",
          meta.originalFilename,
          storedPath,
          fileHash,
          "pending",
        ]
      );

      const batch = insert.rows[0];

      await app.importQueue.add("import-batch", {
        importBatchId: batch.id,
      });

      await recordAuditEvent(
        app.db,
        "holdings.commit",
        userId,
        request.ip ?? null,
        { importBatchId: batch.id, accountId: params.id }
      );

      return reply.code(202).send({
        batch: {
          id: batch.id,
          accountId: batch.account_id,
          status: batch.status,
          createdAt: batch.created_at,
        },
      });
    }
  );

  app.get(
    "/investing/holdings",
    { preHandler: requireAuth },
    async (request) => {
      const params = z
        .object({ accountId: z.string().uuid().optional() })
        .parse(request.query);

      if (params.accountId) {
        const latest = await app.db.query(
          `SELECT MAX(as_of_date) AS as_of_date
           FROM investment_holding_snapshots
           WHERE brokerage_account_id = $1`,
          [params.accountId]
        );
        const asOf = latest.rows[0]?.as_of_date;
        if (!asOf) {
          return { asOfDate: null, holdings: [] };
        }
        const holdings = await app.db.query(
          `SELECT symbol, name, quantity, price, market_value, cost_basis
           FROM investment_holding_snapshots
           WHERE brokerage_account_id = $1 AND as_of_date = $2
           ORDER BY market_value DESC`,
          [params.accountId, asOf]
        );
        return { asOfDate: asOf, holdings: holdings.rows };
      }

      const latestPerAccount = await app.db.query(
        `SELECT brokerage_account_id, MAX(as_of_date) AS as_of_date
         FROM investment_holding_snapshots
         GROUP BY brokerage_account_id`
      );

      if (latestPerAccount.rows.length === 0) {
        return { asOfDate: null, holdings: [] };
      }

      const rows = await app.db.query(
        `SELECT h.symbol, h.name, SUM(h.market_value)::bigint AS market_value
         FROM investment_holding_snapshots h
         JOIN (
           SELECT brokerage_account_id, MAX(as_of_date) AS as_of_date
           FROM investment_holding_snapshots
           GROUP BY brokerage_account_id
         ) latest
         ON latest.brokerage_account_id = h.brokerage_account_id AND latest.as_of_date = h.as_of_date
         GROUP BY h.symbol, h.name
         ORDER BY market_value DESC`
      );

      return { asOfDate: null, holdings: rows.rows };
    }
  );
}
