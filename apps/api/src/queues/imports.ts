import { Queue } from "bullmq";
import { AppConfig } from "../config";

export function createImportQueue(config: AppConfig) {
  return new Queue("import-batches", {
    connection: { url: config.redisUrl },
  });
}
