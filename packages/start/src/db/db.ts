import { attachDatabasePool } from "@vercel/functions";
import { DrizzleQueryError } from "drizzle-orm/errors";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { drizzle } from "drizzle-orm/node-postgres";
import { Result, ResultAsync } from "evercatch";
import type { Pool } from "pg";
import { serverEnv } from "../env/server";
import { AppError } from "../error/error";

import { schema } from "../app/db-schema";
import type { DbSchema } from "../app/register";

/**
 * The Drizzle client, bound to the schema. Server-only: it reads `DATABASE_URL`
 * and opens a connection, so importing it from client code fails the build.
 * Queries belong in a module's repository layer.
 */
export const db: NodePgDatabase<DbSchema> & { $client: Pool } = drizzle(
  requireDatabaseUrl(),
  { schema },
);

// Checked here rather than with the rest of the environment, because an
// application need not have a database at all; one that imports this does.
function requireDatabaseUrl() {
  if (!serverEnv.DATABASE_URL) {
    throw new Error(
      "DATABASE_URL is not set, and the database client needs it. See .env.example.",
    );
  }
  return serverEnv.DATABASE_URL;
}

// Fluid compute suspends an idle instance with its pool's connections still
// open, and they stay open on the database until it times them out. This keeps
// the instance alive until the pool has closed them. Off Vercel it does nothing.
attachDatabasePool(db.$client);

export interface RunQueryOptions {
  /** What identifies the query, for the logs. Never sent to a client. */
  context?: object;
}

export interface RunQueryOneOptions extends RunQueryOptions {
  /**
   * The error's internal message when there is no row, which makes it a
   * `NOT_FOUND`. Leave it out where a row must come back, as from an insert:
   * its absence is then a `DATABASE` error.
   */
  notFound?: string;
}

/**
 * Runs a query and turns a driver failure into a `DATABASE` error, or a
 * `CONFLICT` one when the query breaks a unique constraint. Every
 * repository needs this; one that forgets it lets a driver exception escape as
 * an unhandled rejection.
 *
 * @example
 * return await runQuery(
 *   "Getting todos",
 *   db.query.todos.findMany({ where: eq(todos.userId, userId) }),
 *   { context: { userId } },
 * );
 */
export async function runQuery<TResult>(
  description: string,
  query: Promise<TResult>,
  { context }: RunQueryOptions = {},
) {
  return await ResultAsync.from(query, (e) => {
    // Drizzle's message ends with the bound parameters, which are user content
    // (a post's text, an email address) and would go to the logs and PostHog.
    // The driver's own error says what went wrong; the SQL says where.
    if (e instanceof DrizzleQueryError) {
      return AppError.from(e.cause, errorTypeOf(e.cause), {
        description,
        context: { ...context, query: e.query },
      });
    }
    return AppError.from(e, errorTypeOf(e), { description, context });
  });
}

/**
 * `runQuery` for a query about a single row, such as an insert or a write by
 * id with `returning`: the result is the first row rather than an array, and no
 * row is an error.
 *
 * @example
 * return await runQueryOne(
 *   "Deleting todo",
 *   db.delete(todos).where(eq(todos.id, id)).returning({ id: todos.id }),
 *   { context: { id }, notFound: "Todo not found" },
 * );
 */
export async function runQueryOne<TRow>(
  description: string,
  query: Promise<TRow[]>,
  { context, notFound }: RunQueryOneOptions = {},
) {
  const [error, rows] = await runQuery(description, query, { context });
  if (error) return Result.err(error);

  if (rows.length === 0) {
    return Result.err(
      notFound === undefined
        ? new AppError("Query returned no rows", AppError.Type.DATABASE, {
            description,
            context,
          })
        : new AppError(notFound, AppError.Type.NOT_FOUND, {
            description,
            context,
          }),
    );
  }
  return Result.ok(rows[0]);
}

/** Postgres's SQLSTATE for a row that would break a unique constraint. */
const UNIQUE_VIOLATION = "23505";

// A duplicate is the caller asking for something already taken, not the
// database failing, so it is served as a 409 and kept out of analytics.
function errorTypeOf(cause: unknown) {
  return cause instanceof Error &&
    "code" in cause &&
    cause.code === UNIQUE_VIOLATION
    ? AppError.Type.CONFLICT
    : AppError.Type.DATABASE;
}
