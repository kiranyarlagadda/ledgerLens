import { Pool } from "pg";
import { AppConfig } from "./config";

export function createDbPool(config: AppConfig) {
  return new Pool({ connectionString: config.databaseUrl });
}
