import { describe, expect, it } from "vitest";
import { buildServer } from "../server";
import { AppConfig } from "../config";

const config: AppConfig = {
  port: 0,
  bindAddr: "127.0.0.1",
  allowPublicBind: false,
  allowLanBind: false,
  allowedCidrs: [],
  trustProxy: false,
  secureCookie: false,
  storeRawRows: false,
  uploadDir: "uploads",
  redisUrl: process.env.REDIS_URL || "redis://127.0.0.1:6379",
  databaseUrl:
    process.env.DATABASE_URL ||
    "postgres://ledgerlens:ledgerlens@127.0.0.1:5432/ledgerlens",
  sessionSecret: "test-session-secret-32-characters-long",
};

describe("dedupe", () => {
  it("prevents duplicate fingerprints", async () => {
    const app = buildServer(config);
    await app.ready();

    const username = `user_${Date.now()}`;
    await app.db.query(
      "INSERT INTO users (username, password_hash) VALUES ($1, $2)",
      [username, "hash"]
    );
    const user = await app.db.query("SELECT id FROM users WHERE username = $1", [username]);
    const userId = user.rows[0].id;

    const account = await app.db.query(
      "INSERT INTO accounts (user_id, institution, account_type, name, currency) VALUES ($1, $2, $3, $4, $5) RETURNING id",
      [userId, "sofi", "bank", "Checking", "USD"]
    );
    const accountId = account.rows[0].id;

    const batch = await app.db.query(
      "INSERT INTO import_batches (account_id, source_type, original_filename, storage_path, file_hash, status) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id",
      [accountId, "csv", "file.csv", "uploads/test.csv", "hash", "success"]
    );
    const batchId = batch.rows[0].id;

    const insert1 = await app.db.query(
      `INSERT INTO transactions
        (account_id, posted_date, amount_signed, description_raw, normalized_description, merchant_name, pending, import_batch_id, fingerprint)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT (account_id, fingerprint) DO NOTHING`,
      [accountId, "2024-01-01", -1000, "Test", "test", "test", false, batchId, "fingerprint"]
    );

    const insert2 = await app.db.query(
      `INSERT INTO transactions
        (account_id, posted_date, amount_signed, description_raw, normalized_description, merchant_name, pending, import_batch_id, fingerprint)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT (account_id, fingerprint) DO NOTHING`,
      [accountId, "2024-01-01", -1000, "Test", "test", "test", false, batchId, "fingerprint"]
    );

    expect(insert1.rowCount).toBe(1);
    expect(insert2.rowCount).toBe(0);

    const count = await app.db.query(
      "SELECT COUNT(*)::int AS count FROM transactions WHERE account_id = $1",
      [accountId]
    );
    expect(count.rows[0].count).toBe(1);

    await app.db.query("DELETE FROM transactions WHERE account_id = $1", [accountId]);
    await app.db.query("DELETE FROM import_batches WHERE id = $1", [batchId]);
    await app.db.query("DELETE FROM accounts WHERE id = $1", [accountId]);
    await app.db.query("DELETE FROM users WHERE id = $1", [userId]);

    await app.close();
  });
});
