import { buildApp } from "./app.js";
import { loadConfig } from "./config/env.js";
import { createLogger } from "./utils/logger.js";

const config = loadConfig();
const logger = createLogger(config.logLevel);
const app = buildApp({
  config,
  logger,
});

try {
  const address = await app.listen({
    host: config.host,
    port: config.port,
  });

  logger.info("Claude Anthropic proxy listening", {
    address,
    provider: config.provider,
  });
} catch (error) {
  logger.error("Failed to start server", {
    error: error instanceof Error ? error.message : String(error),
  });
  process.exit(1);
}
