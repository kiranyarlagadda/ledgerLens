import { FastifyInstance } from "fastify";
import { z } from "zod";
import { requireAuth } from "../lib/auth-guard";
import { recordAuditEvent } from "../lib/audit";

const listSchema = z.object({
  accountId: z.string().uuid().optional(),
  accountIds: z.string().optional(),
  from: z.string().optional(),
  to: z.string().optional(),
  categoryId: z.string().uuid().optional(),
  minAmount: z.string().optional(),
  maxAmount: z.string().optional(),
  q: z.string().optional(),
  merchant: z.string().optional(),
  limit: z.string().optional(),
  offset: z.string().optional(),
});

const updateSchema = z.object({
  categoryId: z.string().uuid().nullable().optional(),
  notes: z.string().max(1000).nullable().optional(),
  isTransferOverride: z.boolean().nullable().optional(),
});

export async function registerTransactionRoutes(app: FastifyInstance) {
  app.get(
    "/transactions",
    { preHandler: requireAuth },
    async (request, reply) => {
      const userId = request.session.userId as string;
      const params = listSchema.parse(request.query);

      const values: any[] = [userId];
      const clauses: string[] = ["a.user_id = $1"];

      if (params.accountId) {
        values.push(params.accountId);
        clauses.push(`t.account_id = $${values.length}`);
      }

      if (params.accountIds) {
        const ids = params.accountIds.split(",").map((v) => v.trim());
        values.push(ids);
        clauses.push(`t.account_id = ANY($${values.length})`);
      }

      if (params.from) {
        values.push(params.from);
        clauses.push(`t.posted_date >= $${values.length}`);
      }

      if (params.to) {
        values.push(params.to);
        clauses.push(`t.posted_date <= $${values.length}`);
      }

      if (params.categoryId) {
        values.push(params.categoryId);
        clauses.push(`t.category_id = $${values.length}`);
      }

      if (params.minAmount) {
        values.push(params.minAmount);
        clauses.push(`t.amount_signed >= $${values.length}`);
      }

      if (params.maxAmount) {
        values.push(params.maxAmount);
        clauses.push(`t.amount_signed <= $${values.length}`);
      }

      if (params.q) {
        values.push(params.q);
        clauses.push(`t.description_tsv @@ plainto_tsquery('simple', $${values.length})`);
      }

      if (params.merchant) {
        values.push(`%${params.merchant}%`);
        clauses.push(`t.merchant_name ILIKE $${values.length}`);
      }

      const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
      const limit = Math.min(Number(params.limit ?? 50), 200);
      const offset = Number(params.offset ?? 0);

      values.push(limit);
      values.push(offset);

      const rows = await app.db.query(
        `SELECT t.id, t.account_id, t.posted_date, t.amount_signed, t.description_raw, t.merchant_name,
                t.category_id, t.notes, t.is_transfer_override, c.name AS category_name
         FROM transactions t
         JOIN accounts a ON a.id = t.account_id
         LEFT JOIN categories c ON c.id = t.category_id
         ${where}
         ORDER BY t.posted_date DESC
         LIMIT $${values.length - 1} OFFSET $${values.length}`,
        values
      );

      return { transactions: rows.rows };
    }
  );

  app.patch(
    "/transactions/:id",
    { preHandler: requireAuth },
    async (request, reply) => {
      const userId = request.session.userId as string;
      const params = z.object({ id: z.string().uuid() }).parse(request.params);
      const body = updateSchema.parse(request.body);

      const fields: string[] = [];
      const values: any[] = [];

      if (body.categoryId !== undefined) {
        values.push(body.categoryId);
        fields.push(`category_id = $${values.length}`);
      }
      if (body.notes !== undefined) {
        values.push(body.notes);
        fields.push(`notes = $${values.length}`);
      }
      if (body.isTransferOverride !== undefined) {
        values.push(body.isTransferOverride);
        fields.push(`is_transfer_override = $${values.length}`);
      }

      if (fields.length === 0) {
        return reply.code(400).send({ error: "No fields to update" });
      }

      values.push(userId);
      values.push(params.id);

      const result = await app.db.query(
        `UPDATE transactions
         SET ${fields.join(", ")}, updated_at = NOW()
         WHERE id = $${values.length} AND account_id IN (
           SELECT id FROM accounts WHERE user_id = $${values.length - 1}
         )
         RETURNING id, account_id, posted_date, amount_signed, description_raw, merchant_name, category_id, notes, is_transfer_override`,
        values
      );

      if (result.rows.length === 0) {
        return reply.code(404).send({ error: "Transaction not found" });
      }

      await recordAuditEvent(app.db, "transactions.update", userId, request.ip ?? null, {
        transactionId: params.id,
      });

      return reply.send({ transaction: result.rows[0] });
    }
  );
}
