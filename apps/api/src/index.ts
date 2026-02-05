import { loadConfig } from "./config";
import { buildServer } from "./server";

async function start() {
  const config = loadConfig();
  const app = buildServer(config);

  await app.listen({ port: config.port, host: config.bindAddr });
}

start().catch((err) => {
  console.error(err);
  process.exit(1);
});
