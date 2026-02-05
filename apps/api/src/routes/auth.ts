import { FastifyInstance } from "fastify";
import { z } from "zod";
import { hashPassword, verifyPassword } from "../lib/password";
import { recordAuditEvent } from "../lib/audit";

const credentialsSchema = z.object({
  username: z.string().min(3).max(64),
  password: z.string().min(8).max(128),
});

export async function registerAuthRoutes(app: FastifyInstance) {
  app.post("/auth/bootstrap", async (request, reply) => {
    const body = credentialsSchema.parse(request.body);

    const existing = await app.db.query(
      "SELECT COUNT(*)::int AS count FROM users"
    );

    if (existing.rows[0]?.count > 0) {
      return reply.code(409).send({ error: "Admin user already exists" });
    }

    const passwordHash = await hashPassword(body.password);
    const result = await app.db.query(
      "INSERT INTO users (username, password_hash) VALUES ($1, $2) RETURNING id, username",
      [body.username, passwordHash]
    );

    const user = result.rows[0];
    request.session.userId = user.id;

    await recordAuditEvent(
      app.db,
      "auth.bootstrap",
      user.id,
      request.ip ?? null,
      { username: user.username }
    );

    return reply.send({ ok: true, user: { id: user.id, username: user.username } });
  });

  app.post(
    "/auth/login",
    {
      config: {
        rateLimit: {
          max: 5,
          timeWindow: "1 minute",
        },
      },
    },
    async (request, reply) => {
      const body = credentialsSchema.parse(request.body);

      const result = await app.db.query(
        "SELECT id, username, password_hash, is_active FROM users WHERE username = $1",
        [body.username]
      );

      const user = result.rows[0];
      if (!user || !user.is_active) {
        return reply.code(401).send({ error: "Invalid credentials" });
      }

      const valid = await verifyPassword(user.password_hash, body.password);
      if (!valid) {
        return reply.code(401).send({ error: "Invalid credentials" });
      }

      await app.db.query(
        "UPDATE users SET last_login_at = NOW() WHERE id = $1",
        [user.id]
      );

      request.session.userId = user.id;

      await recordAuditEvent(
        app.db,
        "auth.login",
        user.id,
        request.ip ?? null,
        null
      );

      return reply.send({ ok: true, user: { id: user.id, username: user.username } });
    }
  );

  app.post("/auth/logout", async (request, reply) => {
    const userId = request.session.userId ?? null;
    if (request.session) {
      await request.session.destroy();
    }

    if (userId) {
      await recordAuditEvent(app.db, "auth.logout", userId, request.ip ?? null, null);
    }

    return reply.send({ ok: true });
  });

  app.get("/auth/session", async (request) => {
    const userId = request.session.userId;
    return { authenticated: Boolean(userId) };
  });
}
