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

describe.sequential("analytics", () => {
  it("matches known spending totals", async () => {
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

    const catA = await app.db.query(
      "INSERT INTO categories (name, type) VALUES ($1, $2) RETURNING id",
      ["Groceries", "expense"]
    );
    const catB = await app.db.query(
      "INSERT INTO categories (name, type) VALUES ($1, $2) RETURNING id",
      ["Rent", "expense"]
    );

    await app.db.query(
      `INSERT INTO transactions
        (account_id, posted_date, amount_signed, description_raw, normalized_description, merchant_name, pending, category_id, fingerprint)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [accountId, "2024-01-05", -1000, "GROCERY", "grocery", "grocery", false, catA.rows[0].id, "fp1"]
    );
    await app.db.query(
      `INSERT INTO transactions
        (account_id, posted_date, amount_signed, description_raw, normalized_description, merchant_name, pending, category_id, fingerprint)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [accountId, "2024-01-10", -2000, "RENT", "rent", "rent", false, catB.rows[0].id, "fp2"]
    );
    await app.db.query(
      `INSERT INTO transactions
        (account_id, posted_date, amount_signed, description_raw, normalized_description, merchant_name, pending, fingerprint)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [accountId, "2024-01-15", 5000, "PAYROLL", "payroll", "payroll", false, "fp3"]
    );

    const spending = await app.inject({
      method: "GET",
      url: "/analytics/spending?from=2024-01-01&to=2024-01-31",
      headers: { cookie: cookieHeader },
    });

    const spendingBody = spending.json();
    const totals = spendingBody.byCategory.reduce((acc: any, row: any) => {
      acc[row.category_name] = Number(row.total);
      return acc;
    }, {});

    expect(totals.Groceries).toBe(1000);
    expect(totals.Rent).toBe(2000);

    const netWorth = await app.inject({
      method: "GET",
      url: "/analytics/net-worth?from=2024-01-01&to=2024-01-31",
      headers: { cookie: cookieHeader },
    });

    const netWorthBody = netWorth.json();
    expect(Number(netWorthBody.series[0].net_worth)).toBe(2000);

    await app.db.query("DELETE FROM transactions WHERE account_id = $1", [accountId]);
    await app.db.query("DELETE FROM categories WHERE id = $1", [catA.rows[0].id]);
    await app.db.query("DELETE FROM categories WHERE id = $1", [catB.rows[0].id]);
    await app.db.query("DELETE FROM accounts WHERE id = $1", [accountId]);
    await app.db.query("DELETE FROM users WHERE username = $1", [username]);

    await app.close();
  });
});
