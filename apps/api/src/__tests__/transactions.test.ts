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

describe.sequential("transactions", () => {
  it("updates category assignment", async () => {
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

    const accountId = accountRes.json().account.id;

    const category = await app.db.query(
      "INSERT INTO categories (name, type) VALUES ($1, $2) RETURNING id",
      ["Groceries", "expense"]
    );

    const transaction = await app.db.query(
      `INSERT INTO transactions
        (account_id, posted_date, amount_signed, description_raw, normalized_description, merchant_name, pending, fingerprint)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id`,
      [accountId, "2024-01-01", -1000, "Test", "test", "test", false, "fp-assign"]
    );

    const txId = transaction.rows[0].id;

    const update = await app.inject({
      method: "PATCH",
      url: `/transactions/${txId}`,
      payload: { categoryId: category.rows[0].id },
      headers: { cookie: cookieHeader },
    });

    expect(update.statusCode).toBe(200);

    const check = await app.db.query(
      "SELECT category_id FROM transactions WHERE id = $1",
      [txId]
    );

    expect(check.rows[0].category_id).toBe(category.rows[0].id);

    await app.db.query("DELETE FROM transactions WHERE id = $1", [txId]);
    await app.db.query("DELETE FROM categories WHERE id = $1", [category.rows[0].id]);
    await app.db.query("DELETE FROM accounts WHERE id = $1", [accountId]);
    await app.db.query("DELETE FROM users WHERE username = $1", [username]);

    await app.close();
  });
});
