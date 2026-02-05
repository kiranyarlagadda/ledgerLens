import { FastifyInstance } from "fastify";
import { z } from "zod";
import { requireAuth } from "../lib/auth-guard";
import { recordAuditEvent } from "../lib/audit";

const categoryType = z.enum(["income", "expense", "transfer", "investment"]);

const createSchema = z.object({
  name: z.string().min(1).max(120),
  parentId: z.string().uuid().nullable().optional(),
  type: categoryType,
});

const updateSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  parentId: z.string().uuid().nullable().optional(),
  type: categoryType.optional(),
});

function mapCategory(row: any) {
  return {
    id: row.id,
    name: row.name,
    parentId: row.parent_id,
    type: row.type,
  };
}

export async function registerCategoryRoutes(app: FastifyInstance) {
  app.get("/categories", { preHandler: requireAuth }, async () => {
    const result = await app.db.query(
      "SELECT id, name, parent_id, type FROM categories ORDER BY name"
    );
    return { categories: result.rows.map(mapCategory) };
  });

  app.post(
    "/categories",
    { preHandler: requireAuth },
    async (request, reply) => {
      const userId = request.session.userId as string;
      const body = createSchema.parse(request.body);

      const result = await app.db.query(
        `INSERT INTO categories (name, parent_id, type)
         VALUES ($1, $2, $3)
         RETURNING id, name, parent_id, type`,
        [body.name, body.parentId ?? null, body.type]
      );

      const category = mapCategory(result.rows[0]);

      await recordAuditEvent(
        app.db,
        "categories.create",
        userId,
        request.ip ?? null,
        { categoryId: category.id }
      );

      return reply.code(201).send({ category });
    }
  );

  app.patch(
    "/categories/:id",
    { preHandler: requireAuth },
    async (request, reply) => {
      const userId = request.session.userId as string;
      const params = z.object({ id: z.string().uuid() }).parse(request.params);
      const body = updateSchema.parse(request.body);

      const fields: string[] = [];
      const values: any[] = [];

      if (body.name !== undefined) {
        values.push(body.name);
        fields.push(`name = $${values.length}`);
      }
      if (body.parentId !== undefined) {
        values.push(body.parentId);
        fields.push(`parent_id = $${values.length}`);
      }
      if (body.type !== undefined) {
        values.push(body.type);
        fields.push(`type = $${values.length}`);
      }

      if (fields.length === 0) {
        return reply.code(400).send({ error: "No fields to update" });
      }

      values.push(params.id);
      const result = await app.db.query(
        `UPDATE categories SET ${fields.join(", ")}, updated_at = NOW()
         WHERE id = $${values.length}
         RETURNING id, name, parent_id, type`,
        values
      );

      if (result.rows.length === 0) {
        return reply.code(404).send({ error: "Category not found" });
      }

      const category = mapCategory(result.rows[0]);

      await recordAuditEvent(
        app.db,
        "categories.update",
        userId,
        request.ip ?? null,
        { categoryId: category.id }
      );

      return reply.send({ category });
    }
  );
}
