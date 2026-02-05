import Fastify from "fastify";
import cookie from "@fastify/cookie";
import session from "@fastify/session";
import rateLimit from "@fastify/rate-limit";
import multipart from "@fastify/multipart";
import { AppConfig } from "./config";
import { createDbPool } from "./db";
import { buildCidrGuard } from "./lib/cidr-guard";
import { registerAuthRoutes } from "./routes/auth";
import { registerAccountRoutes } from "./routes/accounts";
import { registerImportRoutes } from "./routes/imports";
import { registerCategoryRoutes } from "./routes/categories";
import { registerRuleRoutes } from "./routes/rules";
import { registerTransactionRoutes } from "./routes/transactions";
import { registerInvestingRoutes } from "./routes/investing";
import { registerAnalyticsRoutes } from "./routes/analytics";
import { createImportQueue } from "./queues/imports";

export function buildServer(config: AppConfig) {
  const app = Fastify({
    logger: true,
    trustProxy: config.trustProxy,
  });

  const db = createDbPool(config);
  app.decorate("db", db);
  app.decorate("config", config);

  const importQueue = createImportQueue(config);
  app.decorate("importQueue", importQueue);
  app.addHook("onClose", async () => {
    await db.end();
    await importQueue.close();
  });

  app.register(cookie);
  app.register(session, {
    secret: config.sessionSecret,
    cookieName: "ledgerlens_session",
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      secure: config.secureCookie,
      path: "/",
    },
  });

  app.register(rateLimit, { global: false });
  app.register(multipart, {
    limits: { fileSize: 25 * 1024 * 1024 },
  });

  if (config.allowedCidrs.length > 0) {
    app.addHook("onRequest", buildCidrGuard(config.allowedCidrs));
  }

  app.get("/health", async () => ({ ok: true }));

  registerAuthRoutes(app);
  registerAccountRoutes(app);
  registerImportRoutes(app);
  registerCategoryRoutes(app);
  registerRuleRoutes(app);
  registerTransactionRoutes(app);
  registerInvestingRoutes(app);
  registerAnalyticsRoutes(app);

  return app;
}
