// Applies the control database migrations. Runs as its own step before core starts
// (see contributing/infrastructure.md), never inside the server process.
import { fileURLToPath } from "node:url";
import { migrate } from "@keeyl/migrate";
import pg from "pg";
import { createLogger } from "./log.ts";

const log = createLogger();
const url = process.env.DATABASE_URL;
if (!url) {
  log.error("DATABASE_URL is not set");
  process.exit(1);
}

// `src/` and `dist/` are both one level below the package root.
const dir = fileURLToPath(new URL("../migrations", import.meta.url));
const client = new pg.Client({ connectionString: url });

try {
  await client.connect();
  const { applied } = await migrate({
    client,
    dir,
    schema: "public",
    log: (msg) => log.info(msg),
  });
  log.info("control migrations done", { applied: applied.length });
} catch (error) {
  log.error("control migrations failed", {
    error: String(error),
    cause: error instanceof Error ? String(error.cause ?? "") : "",
  });
  process.exitCode = 1;
} finally {
  await client.end();
}
