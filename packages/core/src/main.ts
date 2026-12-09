import { serve } from "@hono/node-server";
import { createApp } from "./app.ts";
import { loadConfig } from "./config.ts";
import { createPool, pingDb } from "./db.ts";
import { createLogger } from "./log.ts";

const config = loadConfig();
const log = createLogger(config.LOG_LEVEL);
const pool = createPool(config.DATABASE_URL);
pool.on("error", (error) => log.error("idle database client error", { error: String(error) }));

let shuttingDown = false;
const app = createApp({
  checkDb: () => pingDb(pool),
  isShuttingDown: () => shuttingDown,
});

const server = serve({ fetch: app.fetch, port: config.PORT }, (info) => {
  log.info("core listening", { port: info.port });
});

// Graceful shutdown: stop accepting connections, let in-flight requests finish,
// then close the pool. Force-exit if it takes too long.
async function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  log.info("shutting down", { signal });

  const timer = setTimeout(() => {
    log.warn("shutdown timed out, exiting");
    process.exit(1);
  }, config.SHUTDOWN_TIMEOUT_MS);
  timer.unref();

  await new Promise<void>((resolve) => server.close(() => resolve()));
  await pool.end();
  log.info("shutdown complete");
  process.exit(0);
}

process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
