import typescript from "@rollup/plugin-typescript";
import { readFileSync } from "node:fs";

const { version } = JSON.parse(readFileSync("package.json", "utf8"));

// The scaffolded app depends on `^version` of @fransek/start; the two are
// released together (`fixed` in .changeset/config.json), so this CLI's own
// version is the one to use. The preview workflow sets START_VERSION to the
// URL of the @fransek/start preview instead.
const startVersion = process.env.START_VERSION || `^${version}`;

/** @returns {import('rollup').Plugin} */
const injectVersions = () => ({
  name: "inject-versions",
  transform: (code) =>
    code
      .replaceAll("__VERSION__", JSON.stringify(version))
      .replaceAll("__START_VERSION__", JSON.stringify(startVersion)),
});

/** @type {import('rollup').RollupOptions} */
export default {
  input: "src/index.ts",
  external: (id) => id.startsWith("node:"),
  output: {
    file: "dist/index.js",
    format: "esm",
    banner: "#!/usr/bin/env node",
  },
  plugins: [
    typescript({ tsconfig: "tsconfig.json", noEmit: false }),
    injectVersions(),
  ],
};
