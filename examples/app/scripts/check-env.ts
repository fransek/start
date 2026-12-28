// Runs `fransek-start check-env` on the example app, and fails unless it checks
// the package's variables and the app's own (`src/start.env.ts` and
// `src/start.env-client.ts`) together.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const appRoot = fileURLToPath(new URL("..", import.meta.url));
const bin = fileURLToPath(
  new URL("../../../packages/start/bin/fransek-start.mjs", import.meta.url),
);

function run(env: Record<string, string>) {
  const { status, stdout, stderr } = spawnSync(
    process.execPath,
    [bin, "check-env"],
    { cwd: appRoot, encoding: "utf8", env: { PATH: process.env.PATH, ...env } },
  );
  return { status, output: stdout + stderr };
}

const valid = {
  DATABASE_URL: "postgres://example:example@localhost:5432/example",
  BETTER_AUTH_SECRET: "example-only-secret-not-for-production",
  GREETING: "Hi",
  VITE_CONTACT_EMAIL: "hello@example.com",
};
const accepted = run(valid);
const rejected = run({
  GREETING: "a greeting that is too long",
  VITE_CONTACT_EMAIL: "not an address",
});

const missing = Object.keys(valid).filter(
  (name) => !rejected.output.includes(`  ${name}: `),
);
let failed = false;
if (accepted.status !== 0) {
  failed = true;
  console.error(`✗ a valid environment is rejected\n${accepted.output}`);
}
if (rejected.status !== 1 || missing.length) {
  failed = true;
  console.error(
    `✗ an invalid environment is not reported in full (${missing.join(", ")})\n${rejected.output}`,
  );
}
if (!failed) console.log("✓ check-env covers the package's and the app's own");
process.exit(failed ? 1 : 0);
