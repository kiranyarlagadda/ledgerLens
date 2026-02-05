import "fastify";
import { Pool } from "pg";
import { AppConfig } from "../config";
import { Queue } from "bullmq";

declare module "fastify" {
  interface FastifyInstance {
    db: Pool;
    config: AppConfig;
    importQueue: Queue;
  }

  interface Session {
    userId?: string;
  }
}
