import { FastifyInstance } from "fastify";
import { z } from "zod";
import { requireAuth } from "../lib/auth-guard";
import { recordAuditEvent } from "../lib/audit";

const institutionSchema = z.enum([
  "sofi",
  "wellsfargo",
  "chase",
  "discover",
  "robinhood",
  "fidelity",
  "sofi-invest",
]);

const accountTypeSchema = z.enum(["bank", "credit", "brokerage"]);

const dateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .optional();

const createAccountSchema = z.object({
  institution: institutionSchema,
  accountType: accountTypeSchema,
  name: z.string().min(1).max(200),
  currency: z.string().min(3).max(6).default("USD"),
  externalId: z.string().max(200).optional(),
  openedAt: dateString,
  closedAt: dateString,
});

const updateAccountSchema = z.object({
  institution: institutionSchema.optional(),
  accountType: accountTypeSchema.optional(),
  name: z.string().min(1).max(200).optional(),
  currency: z.string().min(3).max(6).optional(),
  externalId: z.string().max(200).optional(),
  openedAt: dateString,
  closedAt: dateString,
});

function mapAccount(row: any) {
  return {
    id: row.id,
    institution: row.institution,
    accountType: row.account_type,
    name: row.name,
    currency: row.currency,
    externalId: row.external_id,
    openedAt: row.opened_at,
    closedAt: row.closed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function registerAccountRoutes(app: FastifyInstance) {
  app.get(
    "/accounts",
    { preHandler: requireAuth },
    async (request) => {
      const userId = request.session.userId as string;
      const result = await app.db.query(
        "SELECT * FROM accounts WHERE user_id = $1 ORDER BY created_at DESC",
        [userId]
      );
      return { accounts: result.rows.map(mapAccount) };
    }
  );

  app.post(
    "/accounts",
    { preHandler: requireAuth },
    async (request, reply) => {
      const userId = request.session.userId as string;
      const body = createAccountSchema.parse(request.body);

      const result = await app.db.query(
        `INSERT INTO accounts
          (user_id, institution, account_type, name, currency, external_id, opened_at, closed_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING *`,
        [
          userId,
          body.institution,
          body.accountType,
          body.name,
          body.currency,
          body.externalId ?? null,
          body.openedAt ?? null,
          body.closedAt ?? null,
        ]
      );

      const account = mapAccount(result.rows[0]);

      await recordAuditEvent(
        app.db,
        "accounts.create",
        userId,
        request.ip ?? null,
        { accountId: account.id }
      );

      return reply.code(201).send({ account });
    }
  );

  app.patch(
    "/accounts/:id",
    { preHandler: requireAuth },
    async (request, reply) => {
      const userId = request.session.userId as string;
      const params = z.object({ id: z.string().uuid() }).parse(request.params);
      const body = updateAccountSchema.parse(request.body);

      const fields = [
        "institution",
        "account_type",
        "name",
        "currency",
        "external_id",
        "opened_at",
        "closed_at",
      ];
      const values = [
        body.institution,
        body.accountType,
        body.name,
        body.currency,
        body.externalId,
        body.openedAt,
        body.closedAt,
      ];

      const assignments: string[] = [];
      const paramsList: any[] = [];

      fields.forEach((field, index) => {
        if (values[index] !== undefined) {
          paramsList.push(values[index]);
          assignments.push(`${field} = $${paramsList.length}`);
        }
      });

      if (assignments.length === 0) {
        return reply.code(400).send({ error: "No fields to update" });
      }

      paramsList.push(userId);
      paramsList.push(params.id);

      const result = await app.db.query(
        `UPDATE accounts
         SET ${assignments.join(", ")}, updated_at = NOW()
         WHERE user_id = $${paramsList.length - 1} AND id = $${paramsList.length}
         RETURNING *`,
        paramsList
      );

      if (result.rows.length === 0) {
        return reply.code(404).send({ error: "Account not found" });
      }

      const account = mapAccount(result.rows[0]);

      await recordAuditEvent(
        app.db,
        "accounts.update",
        userId,
        request.ip ?? null,
        { accountId: account.id }
      );

      return reply.send({ account });
    }
  );
}
