import { Hono } from "hono";

export interface AppDeps {
  /** Resolves when the database answers; throws otherwise. */
  checkDb: () => Promise<void>;
  /** True once shutdown has started, so readiness fails and traffic drains. */
  isShuttingDown: () => boolean;
}

export function createApp(deps: AppDeps) {
  const app = new Hono();

  // Liveness: the process is up. Never touches dependencies.
  app.get("/healthz", (c) => c.json({ status: "ok" }));

  // Readiness: the process can serve traffic right now.
  app.get("/readyz", async (c) => {
    if (deps.isShuttingDown()) {
      return c.json({ status: "shutting_down" }, 503);
    }
    try {
      await deps.checkDb();
      return c.json({ status: "ok" });
    } catch {
      return c.json({ status: "unavailable", reason: "database" }, 503);
    }
  });

  return app;
}
