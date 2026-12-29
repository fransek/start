import { fileURLToPath } from "node:url";
import { run } from "./cli";

declare const __VERSION__: string;
declare const __START_VERSION__: string;

process.exitCode = await run({
  argv: process.argv.slice(2),
  cwd: process.cwd(),
  templatesDir: fileURLToPath(new URL("../templates", import.meta.url)),
  version: __VERSION__,
  startVersion: __START_VERSION__,
  interactive: Boolean(process.stdin.isTTY && process.stdout.isTTY),
});
