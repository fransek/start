import { serverEnvSchema } from "virtual:@fransek/start/env";
import type z from "zod";
import { enabledFeatures } from "../app/enabled-features";
import type { RegisteredServerEnv } from "../app/register";
import { parseTogether } from "./combine";
import type { EnvFeatures } from "./server-schema";
import { packageServerSchema } from "./server-schema";

export type { EnvFeatures } from "./server-schema";

type PackageServerEnv = z.infer<ReturnType<typeof packageServerSchema>>;

/**
 * The package's server variables, and the application's own from
 * `src/start.env.ts` once that is registered as `serverEnv`.
 */
export type ServerEnv = PackageServerEnv &
  Omit<z.output<RegisteredServerEnv>, keyof PackageServerEnv>;

/**
 * Parses a server environment, against the features the application turned
 * on and the variables it declares unless told otherwise; exported for tests,
 * which pass their own.
 */
export function parseServerEnv(
  source: Record<string, unknown>,
  features: EnvFeatures = enabledFeatures,
  appSchema: z.ZodType | undefined = serverEnvSchema as z.ZodType | undefined,
): ServerEnv {
  return parseTogether(
    packageServerSchema(source.NODE_ENV === "production", features),
    appSchema,
    source,
  ) as ServerEnv;
}

/**
 * The server's environment, validated when this module is first imported: the
 * package's variables and the application's own. Server-only: in client code
 * `process.env` is empty. Read variables from here rather than from
 * `process.env`, so each one is declared in a schema.
 */
export const serverEnv: ServerEnv = parseServerEnv(process.env);
