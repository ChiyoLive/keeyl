import { defineConfig } from "tsdown";

export default defineConfig({
  entry: ["src/main.ts", "src/migrate.ts"],
  format: "esm",
  platform: "node",
  // Packages are "type": "module", so plain .js is ESM.
  fixedExtension: false,
  // Workspace packages are bundled in, so the production image only needs
  // the npm dependencies listed in this package.json.
  deps: { alwaysBundle: [/^@keeyl\//] },
});
