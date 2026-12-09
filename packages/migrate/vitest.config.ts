import { defineProject } from "vitest/config";

// Resolve workspace packages (@keeyl/*) to their TypeScript sources, so tests
// never depend on a prior build.
const conditions = ["source"];

export default defineProject({
  resolve: { conditions },
  ssr: { resolve: { conditions, externalConditions: conditions } },
  test: { name: "migrate" },
});
