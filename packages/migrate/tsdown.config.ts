import { defineConfig } from "tsdown";

export default defineConfig({
  entry: ["src/index.ts"],
  format: "esm",
  platform: "node",
  // Packages are "type": "module", so plain .js is ESM.
  fixedExtension: false,
  dts: true,
});
