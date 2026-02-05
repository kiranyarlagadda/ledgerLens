import { FastifyInstance } from "fastify";
import { z } from "zod";
import { requireAuth } from "../lib/auth-guard";
import { recordAuditEvent } from "../lib/audit";

const matchType = z.enum([
  "contains",
  "startsWith",
  "regex",
  "merchantId",
  "accountId",
]);

const createSchema = z.object({
  priority: z.number().int().min(0).max(1000).default(100),
  matchType,
  matchValue: z.string().min(1).max(255),
  categoryId: z.string().uuid().nullable().optional(),
  merchantOverride: z.string().max(255).optional(),
  active: z.boolean().default(true),
});

const updateSchema = z.object({
  priority: z.number().int().min(0).max(1000).optional(),
  matchType: matchType.optional(),
  matchValue: z.string().min(1).max(255).optional(),
  categoryId: z.string().uuid().nullable().optional(),
  merchantOverride: z.string().max(255).optional(),
  active: z.boolean().optional(),
});

const applySchema = z.object({
  dryRun: z.boolean().default(true),
  dateFrom: z.string().optional(),
  dateTo: z.string().optional(),
  accountIds: z.array(z.string().uuid()).optional(),
});

function mapRule(row: any) {
  return {
    id: row.id,
    priority: row.priority,
    matchType: row.match_type,
    matchValue: row.match_value,
    categoryId: row.category_id,
    merchantOverride: row.merchant_override,
    active: row.active,
  };
}

function buildMatchClause(
  rule: { match_type: string; match_value: string },
  values: any[]
) {
  switch (rule.match_type) {
    case "contains": {
      values.push(`%${rule.match_value}%`);
      return `normalized_description ILIKE $${values.length}`;
    }
    case "startsWith": {
      values.push(`${rule.match_value}%`);
      return `normalized_description ILIKE $${values.length}`;
    }
    case "regex": {
      values.push(rule.match_value);
      return `description_raw ~* $${values.length}`;
    }
    case "merchantId": {
      values.push(rule.match_value);
      return `merchant_name = $${values.length}`;
    }
    case "accountId": {
      values.push(rule.match_value);
      return `account_id = $${values.length}`;
    }
    default:
      throw new Error("Unsupported match type");
  }
}

function buildBaseFilters(
  values: any[],
  filters: { dateFrom?: string; dateTo?: string; accountIds?: string[] }
) {
  const clauses: string[] = [];
  if (filters.dateFrom) {
    values.push(filters.dateFrom);
    clauses.push(`posted_date >= $${values.length}`);
  }
  if (filters.dateTo) {
    values.push(filters.dateTo);
    clauses.push(`posted_date <= $${values.length}`);
  }
  if (filters.accountIds && filters.accountIds.length > 0) {
    values.push(filters.accountIds);
    clauses.push(`account_id = ANY($${values.length})`);
  }
  return clauses;
}

async function previewRule(
  app: FastifyInstance,
  rule: any,
  filters: { dateFrom?: string; dateTo?: string; accountIds?: string[] }
) {
  const values: any[] = [];
  const clauses = buildBaseFilters(values, filters);
  clauses.push(buildMatchClause(rule, values));
  clauses.push("category_id IS NULL");

  const where = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
  const count = await app.db.query(
    `SELECT COUNT(*)::int AS count FROM transactions ${where}`,
    values
  );
  const sample = await app.db.query(
    `SELECT id, posted_date, amount_signed, description_raw
     FROM transactions ${where}
     ORDER BY posted_date DESC
     LIMIT 25`,
    values
  );

  return { count: count.rows[0]?.count ?? 0, sample: sample.rows };
}

export async function registerRuleRoutes(app: FastifyInstance) {
  app.get("/rules", { preHandler: requireAuth }, async () => {
    const result = await app.db.query(
      "SELECT * FROM categorization_rules ORDER BY priority ASC, created_at DESC"
    );
    return { rules: result.rows.map(mapRule) };
  });

  app.post("/rules", { preHandler: requireAuth }, async (request, reply) => {
    const userId = request.session.userId as string;
    const body = createSchema.parse(request.body);

    const result = await app.db.query(
      `INSERT INTO categorization_rules
        (priority, match_type, match_value, category_id, merchant_override, active)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [
        body.priority,
        body.matchType,
        body.matchValue,
        body.categoryId ?? null,
        body.merchantOverride ?? null,
        body.active,
      ]
    );

    const rule = mapRule(result.rows[0]);

    await recordAuditEvent(app.db, "rules.create", userId, request.ip ?? null, {
      ruleId: rule.id,
    });

    return reply.code(201).send({ rule });
  });

  app.patch(
    "/rules/:id",
    { preHandler: requireAuth },
    async (request, reply) => {
      const userId = request.session.userId as string;
      const params = z.object({ id: z.string().uuid() }).parse(request.params);
      const body = updateSchema.parse(request.body);

      const fields: string[] = [];
      const values: any[] = [];

      if (body.priority !== undefined) {
        values.push(body.priority);
        fields.push(`priority = $${values.length}`);
      }
      if (body.matchType !== undefined) {
        values.push(body.matchType);
        fields.push(`match_type = $${values.length}`);
      }
      if (body.matchValue !== undefined) {
        values.push(body.matchValue);
        fields.push(`match_value = $${values.length}`);
      }
      if (body.categoryId !== undefined) {
        values.push(body.categoryId);
        fields.push(`category_id = $${values.length}`);
      }
      if (body.merchantOverride !== undefined) {
        values.push(body.merchantOverride);
        fields.push(`merchant_override = $${values.length}`);
      }
      if (body.active !== undefined) {
        values.push(body.active);
        fields.push(`active = $${values.length}`);
      }

      if (fields.length === 0) {
        return reply.code(400).send({ error: "No fields to update" });
      }

      values.push(params.id);
      const result = await app.db.query(
        `UPDATE categorization_rules SET ${fields.join(", ")}, updated_at = NOW()
         WHERE id = $${values.length}
         RETURNING *`,
        values
      );

      if (result.rows.length === 0) {
        return reply.code(404).send({ error: "Rule not found" });
      }

      const rule = mapRule(result.rows[0]);

      await recordAuditEvent(app.db, "rules.update", userId, request.ip ?? null, {
        ruleId: rule.id,
      });

      return reply.send({ rule });
    }
  );

  app.post(
    "/rules/:id/dry-run",
    { preHandler: requireAuth },
    async (request, reply) => {
      const params = z.object({ id: z.string().uuid() }).parse(request.params);
      const filters = applySchema.parse(request.body ?? {});

      const result = await app.db.query(
        "SELECT * FROM categorization_rules WHERE id = $1",
        [params.id]
      );
      if (result.rows.length === 0) {
        return reply.code(404).send({ error: "Rule not found" });
      }

      const preview = await previewRule(app, result.rows[0], filters);
      return reply.send({ preview });
    }
  );

  app.post(
    "/rules/apply",
    { preHandler: requireAuth },
    async (request, reply) => {
      const userId = request.session.userId as string;
      const filters = applySchema.parse(request.body ?? {});

      const rules = await app.db.query(
        "SELECT * FROM categorization_rules WHERE active = true ORDER BY priority ASC"
      );

      const summary: Array<{ ruleId: string; updated: number }> = [];

      for (const rule of rules.rows) {
        const values: any[] = [];
        const clauses = buildBaseFilters(values, filters);
        clauses.push(buildMatchClause(rule, values));
        clauses.push("category_id IS NULL");

        const where = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";

        if (filters.dryRun) {
          const count = await app.db.query(
            `SELECT COUNT(*)::int AS count FROM transactions ${where}`,
            values
          );
          summary.push({ ruleId: rule.id, updated: count.rows[0]?.count ?? 0 });
          continue;
        }

        values.push(rule.category_id);
        values.push(rule.merchant_override ?? null);

        const update = await app.db.query(
          `UPDATE transactions
           SET category_id = $${values.length - 1},
               merchant_name = COALESCE($${values.length}, merchant_name),
               updated_at = NOW()
           ${where}`,
          values
        );

        summary.push({ ruleId: rule.id, updated: update.rowCount ?? 0 });
      }

      await recordAuditEvent(app.db, "rules.apply", userId, request.ip ?? null, {
        dryRun: filters.dryRun,
      });

      return reply.send({ summary, dryRun: filters.dryRun });
    }
  );
}
