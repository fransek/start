// Runs `fransek-start grant-admin` on the example app against the Postgres in
// DATABASE_URL, and fails unless the user's role follows. The command loads the
// app's Better Auth instance outside the app's own server, which only running
// it shows to work.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { Client } from "pg";

const appRoot = fileURLToPath(new URL("..", import.meta.url));
const bin = fileURLToPath(
  new URL("../../../packages/start/bin/fransek-start.mjs", import.meta.url),
);
const { DATABASE_URL } = process.env;
if (!DATABASE_URL) {
  console.error("Set DATABASE_URL to a Postgres database to test in.");
  process.exit(1);
}

// A schema of its own, so a database with the app's tables is left alone.
const SCHEMA = "check_grant_admin";
const url = new URL(DATABASE_URL);
url.searchParams.set("options", `-c search_path=${SCHEMA}`);
const email = "ada@example.com";

function run(...args: string[]) {
  const { status, stdout, stderr } = spawnSync(
    process.execPath,
    [bin, "grant-admin", email, ...args],
    {
      cwd: appRoot,
      encoding: "utf8",
      env: { PATH: process.env.PATH, DATABASE_URL: url.href },
    },
  );
  return { status, output: stdout + stderr };
}

const client = new Client({ connectionString: DATABASE_URL });
await client.connect();
const failures: string[] = [];

async function expectRole(
  what: string,
  result: ReturnType<typeof run>,
  status: number,
  role: string,
) {
  const { rows } = await client.query(`select role from ${SCHEMA}."user"`);
  if (result.status === status && rows[0].role === role) return;
  failures.push(
    `✗ ${what}: exit ${result.status}, role ${rows[0].role}\n${result.output}`,
  );
}

try {
  await client.query(`create schema ${SCHEMA}`);
  // The columns of `user` in src/db/schema.ts.
  await client.query(`create table ${SCHEMA}."user" (
    id text primary key, name text not null, email text not null unique,
    email_verified boolean not null, image text,
    created_at timestamp not null, updated_at timestamp not null,
    role text, banned boolean default false, ban_reason text,
    ban_expires timestamp
  )`);
  await client.query(
    `insert into ${SCHEMA}."user" values
      ('u1', 'Ada', $1, false, null, now(), now(), 'user')`,
    [email],
  );

  await expectRole("an unverified email is not refused", run(), 1, "user");
  await expectRole(
    "the role is not granted",
    run("--allow-unverified"),
    0,
    "user,admin",
  );
  await expectRole("the role is not revoked", run("--revoke"), 0, "user");
} finally {
  await client.query(`drop schema if exists ${SCHEMA} cascade`);
  await client.end();
}
if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
console.log("✓ grant-admin changes a user's role");
