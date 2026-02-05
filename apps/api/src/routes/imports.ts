import { FastifyInstance } from "fastify";
import { z } from "zod";
import { parse as parseCsv } from "csv-parse/sync";
import { requireAuth } from "../lib/auth-guard";
import { recordAuditEvent } from "../lib/audit";
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";

const MAX_PREVIEW_ROWS = 50;
const allowedExtensions = new Set([".csv", ".ofx", ".qfx"]);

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

function detectExtension(filename: string) {
  return path.extname(filename).toLowerCase();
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

export async function registerImportRoutes(app: FastifyInstance) {
  app.post(
    "/accounts/:id/imports/preview",
    { preHandler: requireAuth },
    async (request, reply) => {
      const params = z.object({ id: z.string().uuid() }).parse(request.params);
      const userId = request.session.userId as string;

      const account = await app.db.query(
        "SELECT id FROM accounts WHERE id = $1 AND user_id = $2",
        [params.id, userId]
      );
      if (account.rows.length === 0) {
        return reply.code(404).send({ error: "Account not found" });
      }

      const data = await request.file();
      if (!data) {
        return reply.code(400).send({ error: "File is required" });
      }

      const filename = data.filename ?? "upload";
      const extension = detectExtension(filename);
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

      if (extension !== ".csv") {
        return reply.code(400).send({
          error: "Only CSV preview is supported in MVP",
        });
      }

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
        detectedType: "csv",
        columns,
        rows: preview,
        warnings: [],
      });
    }
  );

  app.post(
    "/accounts/:id/imports/commit",
    { preHandler: requireAuth },
    async (request, reply) => {
      const params = z.object({ id: z.string().uuid() }).parse(request.params);
      const body = z.object({ uploadId: z.string().uuid() }).parse(request.body);
      const userId = request.session.userId as string;

      const account = await app.db.query(
        "SELECT id FROM accounts WHERE id = $1 AND user_id = $2",
        [params.id, userId]
      );
      if (account.rows.length === 0) {
        return reply.code(404).send({ error: "Account not found" });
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

      const sourceType = meta.extension.replace(".", "");
      if (sourceType !== "csv") {
        return reply.code(400).send({ error: "Only CSV imports are supported in MVP" });
      }

      const insert = await app.db.query(
        `INSERT INTO import_batches
          (account_id, source_type, original_filename, storage_path, file_hash, status)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING *`,
        [
          params.id,
          sourceType,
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
        "imports.commit",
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
    "/accounts/:id/imports",
    { preHandler: requireAuth },
    async (request, reply) => {
      const params = z.object({ id: z.string().uuid() }).parse(request.params);
      const userId = request.session.userId as string;

      const account = await app.db.query(
        "SELECT id FROM accounts WHERE id = $1 AND user_id = $2",
        [params.id, userId]
      );
      if (account.rows.length === 0) {
        return reply.code(404).send({ error: "Account not found" });
      }

      const result = await app.db.query(
        `SELECT id, account_id, source_type, original_filename, status, stats, error_log, imported_at, created_at
         FROM import_batches
         WHERE account_id = $1
         ORDER BY created_at DESC`,
        [params.id]
      );

      return { batches: result.rows };
    }
  );

  app.get(
    "/imports/:id",
    { preHandler: requireAuth },
    async (request, reply) => {
      const params = z.object({ id: z.string().uuid() }).parse(request.params);
      const userId = request.session.userId as string;

      const result = await app.db.query(
        `SELECT ib.*
         FROM import_batches ib
         JOIN accounts a ON a.id = ib.account_id
         WHERE ib.id = $1 AND a.user_id = $2`,
        [params.id, userId]
      );

      if (result.rows.length === 0) {
        return reply.code(404).send({ error: "Import batch not found" });
      }

      return { batch: result.rows[0] };
    }
  );

  app.delete(
    "/imports/:id",
    { preHandler: requireAuth },
    async (request, reply) => {
      const params = z.object({ id: z.string().uuid() }).parse(request.params);
      const userId = request.session.userId as string;

      const client = await app.db.connect();
      try {
        await client.query("BEGIN");
        const batch = await client.query(
          `SELECT ib.id
           FROM import_batches ib
           JOIN accounts a ON a.id = ib.account_id
           WHERE ib.id = $1 AND a.user_id = $2`,
          [params.id, userId]
        );
        if (batch.rows.length === 0) {
          await client.query("ROLLBACK");
          return reply.code(404).send({ error: "Import batch not found" });
        }

        const deletedTransactions = await client.query(
          "DELETE FROM transactions WHERE import_batch_id = $1",
          [params.id]
        );
        await client.query(
          "DELETE FROM investment_holding_snapshots WHERE import_batch_id = $1",
          [params.id]
        );
        await client.query(
          "DELETE FROM investment_transactions WHERE import_batch_id = $1",
          [params.id]
        );
        await client.query(
          "DELETE FROM balance_snapshots WHERE import_batch_id = $1",
          [params.id]
        );
        await client.query(
          "DELETE FROM import_batch_rows WHERE import_batch_id = $1",
          [params.id]
        );
        await client.query("DELETE FROM import_batches WHERE id = $1", [
          params.id,
        ]);

        await client.query("COMMIT");

        await recordAuditEvent(
          app.db,
          "imports.rollback",
          userId,
          request.ip ?? null,
          {
            importBatchId: params.id,
            deletedTransactions: deletedTransactions.rowCount ?? 0,
          }
        );

        return reply.send({
          ok: true,
          deletedTransactions: deletedTransactions.rowCount ?? 0,
        });
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      } finally {
        client.release();
      }
    }
  );

  app.post(
    "/imports/:id/reprocess",
    { preHandler: requireAuth },
    async (request, reply) => {
      const params = z.object({ id: z.string().uuid() }).parse(request.params);
      const userId = request.session.userId as string;

      const client = await app.db.connect();
      try {
        await client.query("BEGIN");
        const batch = await client.query(
          `SELECT ib.id
           FROM import_batches ib
           JOIN accounts a ON a.id = ib.account_id
           WHERE ib.id = $1 AND a.user_id = $2`,
          [params.id, userId]
        );
        if (batch.rows.length === 0) {
          await client.query("ROLLBACK");
          return reply.code(404).send({ error: "Import batch not found" });
        }

        await client.query(
          "DELETE FROM transactions WHERE import_batch_id = $1",
          [params.id]
        );
        await client.query(
          "DELETE FROM investment_holding_snapshots WHERE import_batch_id = $1",
          [params.id]
        );
        await client.query(
          "DELETE FROM investment_transactions WHERE import_batch_id = $1",
          [params.id]
        );
        await client.query(
          "DELETE FROM balance_snapshots WHERE import_batch_id = $1",
          [params.id]
        );
        await client.query(
          "DELETE FROM import_batch_rows WHERE import_batch_id = $1",
          [params.id]
        );
        await client.query(
          "UPDATE import_batches SET status = $1, stats = NULL, error_log = NULL, updated_at = NOW() WHERE id = $2",
          ["pending", params.id]
        );

        await client.query("COMMIT");

        await app.importQueue.add("import-batch", {
          importBatchId: params.id,
        });

        await recordAuditEvent(
          app.db,
          "imports.reprocess",
          userId,
          request.ip ?? null,
          { importBatchId: params.id }
        );

        return reply.send({ ok: true });
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      } finally {
        client.release();
      }
    }
  );
}
