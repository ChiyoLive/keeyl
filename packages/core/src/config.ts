import { z } from "zod";

// All configuration comes from environment variables (see contributing/infrastructure.md).
const schema = z.object({
  PORT: z.coerce.number().int().positive().default(3000),
  /** Connection string for the `control` database. */
  DATABASE_URL: z.url(),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),
  /** How long to wait for in-flight requests on SIGTERM before exiting. */
  SHUTDOWN_TIMEOUT_MS: z.coerce.number().int().positive().default(10_000),
});

export type Config = z.infer<typeof schema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const result = schema.safeParse(env);
  if (!result.success) {
    throw new Error(`Invalid configuration:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}
