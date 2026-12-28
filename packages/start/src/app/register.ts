import type { Hono } from "hono";
import type z from "zod";
import type { StartAuth } from "../auth/create";
import type { StartAuthClient } from "../auth/create-client";
import type { AppConfig } from "../config/config";

/**
 * Where an application tells the package its own types, the way TanStack
 * Router's `Register` does. Augment it once, beside `start.config.ts`:
 *
 * @example
 * declare module "@fransek/start/app/register" {
 *   interface Register {
 *     config: typeof config;
 *     appType: import("./src/server/app").AppType;
 *     dbSchema: typeof import("./src/db/schema");
 *     auth: typeof import("./src/start.auth").auth;
 *     authClient: typeof import("./src/start.auth-client").authClient;
 *     serverEnv: typeof import("./src/start.env").serverEnvSchema;
 *     clientEnv: typeof import("./src/start.env-client").clientEnvSchema;
 *   }
 * }
 *
 * Each key is optional; an unregistered one falls back to the loosest type
 * that still works, so `Locale` is `string` until `config` is registered.
 */
export interface Register {}

// An indexed access, not a match against `{ [K in TKey]: infer T }`: that
// resolves every registered type, so a repository typed by `dbSchema` behind
// a controller that feeds `appType` made `AppType` reference itself.
type Registered<TKey extends string, TFallback> = TKey extends keyof Register
  ? Register[TKey]
  : TFallback;

export type RegisteredConfig = Registered<"config", AppConfig<string>>;

/** The application's Hono app type, which types the RPC client. */
export type AppType = Registered<"appType", Hono>;

/** The application's Drizzle schema module, which types `db`. */
export type DbSchema = Registered<"dbSchema", Record<string, unknown>>;

/**
 * The application's Better Auth instance, from `src/start.auth.ts`, which
 * types the session's user with the fields its plugins add.
 */
export type RegisteredAuth = Registered<"auth", StartAuth>;

/** The application's Better Auth browser client, from `src/start.auth-client.ts`. */
export type RegisteredAuthClient = Registered<"authClient", StartAuthClient>;

/** The schema of the application's own server variables, from `src/start.env.ts`. */
export type RegisteredServerEnv = Registered<"serverEnv", z.ZodType<{}>>;

/** The schema of the application's own `VITE_` variables, from `src/start.env-client.ts`. */
export type RegisteredClientEnv = Registered<"clientEnv", z.ZodType<{}>>;
