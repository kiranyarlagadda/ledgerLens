import { FastifyInstance } from "fastify";
import { z } from "zod";
import { requireAuth } from "../lib/auth-guard";

const rangeSchema = z.object({
  from: z.string(),
  to: z.string(),
  accountIds: z.string().optional(),
});

function parseDateRange(query: any) {
  const parsed = rangeSchema.parse(query);
  const from = new Date(parsed.from);
  const to = new Date(parsed.to);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
    throw new Error("Invalid date range");
  }
  const diffDays = Math.ceil(
    (to.getTime() - from.getTime()) / (1000 * 60 * 60 * 24)
  );
  if (diffDays < 0) {
    throw new Error("Invalid date range");
  }
  if (diffDays > 400) {
    throw new Error("Date range too large");
  }
  const accountIds = parsed.accountIds
    ? parsed.accountIds.split(",").map((v) => v.trim())
    : [];
  return { from: parsed.from, to: parsed.to, accountIds };
}

function buildAccountFilter(values: any[], userId: string, accountIds: string[]) {
  const clauses: string[] = ["a.user_id = $1"];
  if (accountIds.length > 0) {
    values.push(accountIds);
    clauses.push(`t.account_id = ANY($${values.length})`);
  }
  return clauses;
}

export async function registerAnalyticsRoutes(app: FastifyInstance) {
  app.get(
    "/analytics/spending",
    { preHandler: requireAuth },
    async (request, reply) => {
      const userId = request.session.userId as string;
      const { from, to, accountIds } = parseDateRange(request.query);

      const values: any[] = [userId, from, to];
      const clauses = buildAccountFilter(values, userId, accountIds);
      clauses.push("t.posted_date BETWEEN $2 AND $3");
      clauses.push("t.amount_signed < 0");
      clauses.push("(t.transfer_group_id IS NULL)");
      clauses.push("(t.is_transfer_override IS NULL OR t.is_transfer_override = false)");

      const where = `WHERE ${clauses.join(" AND ")}`;

      const byCategory = await app.db.query(
        `SELECT t.category_id, c.name AS category_name, SUM(-t.amount_signed)::bigint AS total
         FROM transactions t
         JOIN accounts a ON a.id = t.account_id
         LEFT JOIN categories c ON c.id = t.category_id
         ${where}
         GROUP BY t.category_id, c.name
         ORDER BY total DESC`,
        values
      );

      const monthly = await app.db.query(
        `SELECT date_trunc('month', t.posted_date)::date AS month,
                t.category_id,
                SUM(-t.amount_signed)::bigint AS total
         FROM transactions t
         JOIN accounts a ON a.id = t.account_id
         ${where}
         GROUP BY month, t.category_id
         ORDER BY month ASC`,
        values
      );

      const uncategorized = await app.db.query(
        `SELECT COUNT(*)::int AS count, SUM(-t.amount_signed)::bigint AS total
         FROM transactions t
         JOIN accounts a ON a.id = t.account_id
         ${where} AND t.category_id IS NULL`,
        values
      );

      return {
        byCategory: byCategory.rows,
        monthly: monthly.rows,
        uncategorized: uncategorized.rows[0] ?? { count: 0, total: 0 },
      };
    }
  );

  app.get(
    "/analytics/merchants",
    { preHandler: requireAuth },
    async (request) => {
      const userId = request.session.userId as string;
      const { from, to, accountIds } = parseDateRange(request.query);

      const values: any[] = [userId, from, to];
      const clauses = buildAccountFilter(values, userId, accountIds);
      clauses.push("t.posted_date BETWEEN $2 AND $3");
      clauses.push("t.amount_signed < 0");
      clauses.push("(t.transfer_group_id IS NULL)");
      clauses.push("(t.is_transfer_override IS NULL OR t.is_transfer_override = false)");
      const where = `WHERE ${clauses.join(" AND ")}`;

      const result = await app.db.query(
        `SELECT COALESCE(t.merchant_name, t.normalized_description) AS merchant,
                SUM(-t.amount_signed)::bigint AS total,
                COUNT(*)::int AS count
         FROM transactions t
         JOIN accounts a ON a.id = t.account_id
         ${where}
         GROUP BY merchant
         ORDER BY total DESC
         LIMIT 50`,
        values
      );

      return { merchants: result.rows };
    }
  );

  app.get(
    "/analytics/cashflow",
    { preHandler: requireAuth },
    async (request) => {
      const userId = request.session.userId as string;
      const { from, to, accountIds } = parseDateRange(request.query);

      const values: any[] = [userId, from, to];
      const clauses = buildAccountFilter(values, userId, accountIds);
      clauses.push("t.posted_date BETWEEN $2 AND $3");
      clauses.push("(t.transfer_group_id IS NULL)");
      clauses.push("(t.is_transfer_override IS NULL OR t.is_transfer_override = false)");
      const where = `WHERE ${clauses.join(" AND ")}`;

      const result = await app.db.query(
        `SELECT date_trunc('month', t.posted_date)::date AS month,
                SUM(CASE WHEN t.amount_signed > 0 THEN t.amount_signed ELSE 0 END)::bigint AS income,
                SUM(CASE WHEN t.amount_signed < 0 THEN -t.amount_signed ELSE 0 END)::bigint AS expenses
         FROM transactions t
         JOIN accounts a ON a.id = t.account_id
         ${where}
         GROUP BY month
         ORDER BY month ASC`,
        values
      );

      return { monthly: result.rows };
    }
  );

  app.get(
    "/analytics/net-worth",
    { preHandler: requireAuth },
    async (request) => {
      const userId = request.session.userId as string;
      const { from, to, accountIds } = parseDateRange(request.query);

      const values: any[] = [userId, from, to];
      let accountFilterTransactions = "";
      let accountFilterAccounts = "";
      if (accountIds.length > 0) {
        values.push(accountIds);
        accountFilterTransactions = `AND t.account_id = ANY($${values.length})`;
        accountFilterAccounts = `AND a.id = ANY($${values.length})`;
      }

      const result = await app.db.query(
        `WITH months AS (
           SELECT date_trunc('month', d)::date AS month
           FROM generate_series($2::date, $3::date, interval '1 month') d
         ),
         monthly AS (
           SELECT t.account_id, date_trunc('month', t.posted_date)::date AS month, SUM(t.amount_signed)::bigint AS delta
           FROM transactions t
           JOIN accounts a ON a.id = t.account_id
           WHERE a.user_id = $1 AND t.posted_date BETWEEN $2 AND $3 ${accountFilterTransactions}
           GROUP BY t.account_id, month
         ),
         account_months AS (
           SELECT a.id AS account_id, m.month
           FROM accounts a
           CROSS JOIN months m
           WHERE a.user_id = $1 ${accountFilterAccounts}
         ),
         balances AS (
           SELECT am.account_id, am.month, COALESCE(monthly.delta, 0)::bigint AS delta
           FROM account_months am
           LEFT JOIN monthly ON monthly.account_id = am.account_id AND monthly.month = am.month
         ),
         cumulative AS (
           SELECT account_id, month,
                  SUM(delta) OVER (PARTITION BY account_id ORDER BY month) AS balance
           FROM balances
         ),
         cash AS (
           SELECT month, SUM(balance)::bigint AS cash_balance
           FROM cumulative
           GROUP BY month
         ),
         holdings AS (
           SELECT brokerage_account_id, as_of_date, SUM(market_value)::bigint AS value
           FROM investment_holding_snapshots
           GROUP BY brokerage_account_id, as_of_date
         ),
         holdings_latest AS (
           SELECT m.month, h.brokerage_account_id, h.value,
                  ROW_NUMBER() OVER (
                    PARTITION BY m.month, h.brokerage_account_id
                    ORDER BY h.as_of_date DESC
                  ) AS rn
           FROM months m
           JOIN holdings h ON h.as_of_date <= (m.month + interval '1 month' - interval '1 day')
         ),
         holdings_monthly AS (
           SELECT month, SUM(value)::bigint AS investment_value
           FROM holdings_latest
           WHERE rn = 1
           GROUP BY month
         )
         SELECT m.month,
                COALESCE(c.cash_balance, 0)::bigint AS cash_balance,
                COALESCE(h.investment_value, 0)::bigint AS investment_value,
                (COALESCE(c.cash_balance, 0) + COALESCE(h.investment_value, 0))::bigint AS net_worth
         FROM months m
         LEFT JOIN cash c ON c.month = m.month
         LEFT JOIN holdings_monthly h ON h.month = m.month
         ORDER BY m.month ASC`,
        values
      );

      return { series: result.rows };
    }
  );
}
