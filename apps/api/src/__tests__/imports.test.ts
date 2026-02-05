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

describe.sequential("imports rollback", () => {
  it("deletes transactions for an import batch", async () => {
    const app = buildServer(config);
    await app.ready();

    await app.db.query("TRUNCATE users CASCADE");

    const username = `user_${Date.now()}`;
    const bootstrap = await app.inject({
      method: "POST",
      url: "/auth/bootstrap",
      payload: { username, password: "password123" },
    });

    const cookieHeader = bootstrap.cookies
      .map((item) => `${item.name}=${item.value}`)
      .join("; ");
    expect(cookieHeader.length).toBeGreaterThan(0);

    const accountRes = await app.inject({
      method: "POST",
      url: "/accounts",
      payload: {
        institution: "sofi",
        accountType: "bank",
        name: "Checking",
        currency: "USD",
      },
      headers: { cookie: cookieHeader },
    });

    const accountBody = accountRes.json();
    const accountId = accountBody.account.id;

    const batchInsert = await app.db.query(
      `INSERT INTO import_batches
        (account_id, source_type, original_filename, storage_path, file_hash, status)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id`,
      [
        accountId,
        "csv",
        "file.csv",
        "uploads/test.csv",
        "hash",
        "success",
      ]
    );
    const batchId = batchInsert.rows[0].id;

    await app.db.query(
      `INSERT INTO transactions
        (account_id, posted_date, amount_signed, description_raw, normalized_description, merchant_name,
         pending, import_batch_id, fingerprint)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        accountId,
        "2024-01-01",
        -1234,
        "Test",
        "test",
        "test",
        false,
        batchId,
        "fingerprint-1",
      ]
    );

    const deleteRes = await app.inject({
      method: "DELETE",
      url: `/imports/${batchId}`,
      headers: { cookie: cookieHeader },
    });

    expect(deleteRes.statusCode).toBe(200);

    const remaining = await app.db.query(
      "SELECT COUNT(*)::int AS count FROM transactions WHERE import_batch_id = $1",
      [batchId]
    );

    expect(remaining.rows[0].count).toBe(0);

    await app.db.query("DELETE FROM accounts WHERE id = $1", [accountId]);
    await app.db.query("DELETE FROM users WHERE username = $1", [username]);

    await app.close();
  });
});
