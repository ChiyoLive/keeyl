import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.ts";

describe("health endpoints", () => {
  const ok = async () => {};
  const down = async () => {
    throw new Error("db down");
  };

  it("healthz is always ok", async () => {
    const app = createApp({ checkDb: down, isShuttingDown: () => true });
    const res = await app.request("/healthz");
    expect(res.status).toBe(200);
  });

  it("readyz is ok when the database answers", async () => {
    const app = createApp({ checkDb: ok, isShuttingDown: () => false });
    const res = await app.request("/readyz");
    expect(res.status).toBe(200);
  });

  it("readyz fails when the database is down", async () => {
    const app = createApp({ checkDb: down, isShuttingDown: () => false });
    const res = await app.request("/readyz");
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ reason: "database" });
  });

  it("readyz fails while shutting down", async () => {
    const app = createApp({ checkDb: ok, isShuttingDown: () => true });
    const res = await app.request("/readyz");
    expect(res.status).toBe(503);
  });
});
