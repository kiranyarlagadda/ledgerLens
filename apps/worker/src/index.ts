import { Worker } from "bullmq";
import { Pool } from "pg";
import { parse as parseCsv } from "csv-parse/sync";
import fs from "node:fs/promises";
import path from "node:path";
import { computeFingerprint } from "./parsers/common";
import { detectTransfersForBatch } from "./transfer-detection";
import {
  detectTemplate,
  mapChaseRow,
  mapGenericRow,
  mapSofiRow,
  RawRow,
  ParsedTransaction,
} from "./parsers/transactions";
import { mapHoldingRow, ParsedHolding } from "./parsers/holdings";

const config = {
  databaseUrl:
    process.env.LEDGERLENS_DATABASE_URL ||
    process.env.DATABASE_URL ||
    "postgres://ledgerlens:ledgerlens@127.0.0.1:5432/ledgerlens",
  redisUrl:
    process.env.LEDGERLENS_REDIS_URL ||
    process.env.REDIS_URL ||
    "redis://127.0.0.1:6379",
  storeRawRows: ["1", "true", "yes", "on"].includes(
    (process.env.LEDGERLENS_STORE_RAW_ROWS || "").toLowerCase()
  ),
  uploadDir: process.env.LEDGERLENS_UPLOAD_DIR || "uploads",
  uploadRetentionDays: Number(process.env.LEDGERLENS_UPLOAD_RETENTION_DAYS || 0),
};


async function cleanupUploads() {
  if (!config.uploadRetentionDays || config.uploadRetentionDays <= 0) {
    return;
  }
  const dir = path.resolve(process.cwd(), config.uploadDir);
  try {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    const now = Date.now();
    const retentionMs = config.uploadRetentionDays * 24 * 60 * 60 * 1000;

    for (const entry of entries) {
      if (!entry.isFile()) continue;
      const fullPath = path.join(dir, entry.name);
      const stat = await fs.stat(fullPath);
      if (now - stat.mtimeMs > retentionMs) {
        await fs.unlink(fullPath);
      }
    }
  } catch (err) {
    // Ignore missing directory or cleanup errors.
  }
}

async function processImport(pool: Pool, importBatchId: string) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const batchResult = await client.query(
      `SELECT ib.*, a.institution, a.account_type
       FROM import_batches ib
       JOIN accounts a ON a.id = ib.account_id
       WHERE ib.id = $1`,
      [importBatchId]
    );

    if (batchResult.rows.length === 0) {
      throw new Error("Import batch not found");
    }

    const batch = batchResult.rows[0];

    await client.query(
      "UPDATE import_batches SET status = $1, updated_at = NOW() WHERE id = $2",
      ["processing", importBatchId]
    );

    const buffer = await fs.readFile(batch.storage_path);
    const records = parseCsv(buffer, {
      columns: true,
      skip_empty_lines: true,
      relax_column_count: true,
    }) as RawRow[];

    let rowsParsed = 0;
    let rowsInserted = 0;
    let duplicates = 0;
    const errors: Array<{ row: number; error: string }> = [];

    if (batch.source_type === "csv") {
      const headers = records.length > 0 ? Object.keys(records[0]) : [];
      const template = detectTemplate(headers, batch.institution);

      for (let index = 0; index < records.length; index += 1) {
        const row = records[index];
        rowsParsed += 1;

        let mapped: ParsedTransaction;
        try {
          if (template === "chase") {
            mapped = mapChaseRow(row);
          } else if (template === "sofi") {
            mapped = mapSofiRow(row);
          } else {
            mapped = mapGenericRow(row, batch.account_type);
          }
        } catch (err: any) {
          if (errors.length < 50) {
            errors.push({ row: index + 1, error: err.message || "Parse error" });
          }
          continue;
        }

        if (config.storeRawRows) {
          await client.query(
            "INSERT INTO import_batch_rows (import_batch_id, row_index, raw) VALUES ($1, $2, $3)",
            [importBatchId, index + 1, row]
          );
        }

        const fingerprint = computeFingerprint(
          batch.account_id,
          mapped.postedDate,
          mapped.amountSigned,
          mapped.normalizedDescription,
          mapped.externalTxnId
        );

        const insert = await client.query(
          `INSERT INTO transactions
            (account_id, posted_date, amount_signed, description_raw, normalized_description, merchant_name,
             pending, external_txn_id, import_batch_id, fingerprint)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
           ON CONFLICT (account_id, fingerprint) DO NOTHING`,
          [
            batch.account_id,
            mapped.postedDate,
            mapped.amountSigned,
            mapped.descriptionRaw,
            mapped.normalizedDescription,
            mapped.merchantName,
            false,
            mapped.externalTxnId ?? null,
            importBatchId,
            fingerprint,
          ]
        );

        if (insert.rowCount === 1) {
          rowsInserted += 1;
        } else {
          duplicates += 1;
        }
      }

      await detectTransfersForBatch(client, importBatchId);
    } else if (batch.source_type === "holdings_csv") {
      for (let index = 0; index < records.length; index += 1) {
        const row = records[index];
        rowsParsed += 1;

        let mapped: ParsedHolding;
        try {
          mapped = mapHoldingRow(row);
        } catch (err: any) {
          if (errors.length < 50) {
            errors.push({ row: index + 1, error: err.message || "Parse error" });
          }
          continue;
        }

        if (config.storeRawRows) {
          await client.query(
            "INSERT INTO import_batch_rows (import_batch_id, row_index, raw) VALUES ($1, $2, $3)",
            [importBatchId, index + 1, row]
          );
        }

        const insert = await client.query(
          `INSERT INTO investment_holding_snapshots
            (brokerage_account_id, as_of_date, symbol, name, quantity, price, market_value, cost_basis, import_batch_id)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [
            batch.account_id,
            mapped.asOfDate,
            mapped.symbol,
            mapped.name,
            mapped.quantity,
            mapped.price,
            mapped.marketValue,
            mapped.costBasis,
            importBatchId,
          ]
        );

        if (insert.rowCount === 1) {
          rowsInserted += 1;
        }
      }
    } else {
      throw new Error("Unsupported import type");
    }

    const status = errors.length > 0 ? "partial" : "success";
    const stats = {
      rowsParsed,
      rowsInserted,
      duplicates,
      errors: errors.length,
    };

    await client.query(
      "UPDATE import_batches SET status = $1, stats = $2, error_log = $3, imported_at = NOW(), updated_at = NOW() WHERE id = $4",
      [status, stats, errors.length > 0 ? errors : null, importBatchId]
    );

    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    await pool.query(
      "UPDATE import_batches SET status = $1, error_log = $2, updated_at = NOW() WHERE id = $3",
      ["failed", { error: (err as Error).message }, importBatchId]
    );
    throw err;
  } finally {
    client.release();
  }
}

async function startWorker() {
  const pool = new Pool({ connectionString: config.databaseUrl });

  const worker = new Worker(
    "import-batches",
    async (job) => {
      const importBatchId = job.data.importBatchId as string;
      await processImport(pool, importBatchId);
    },
    {
      connection: { url: config.redisUrl },
    }
  );

  worker.on("failed", (job, err) => {
    console.error("Import job failed", job?.id, err);
  });

  if (config.uploadRetentionDays > 0) {
    cleanupUploads().catch(() => {});
    setInterval(() => {
      cleanupUploads().catch(() => {});
    }, 12 * 60 * 60 * 1000);
  }

  process.on("SIGINT", async () => {
    await worker.close();
    await pool.end();
    process.exit(0);
  });

  process.on("SIGTERM", async () => {
    await worker.close();
    await pool.end();
    process.exit(0);
  });
}

startWorker().catch((err) => {
  console.error(err);
  process.exit(1);
});
