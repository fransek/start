import { clientEnvSchema } from "virtual:@fransek/start/env-client";
import z from "zod";
import type { RegisteredClientEnv } from "../app/register";
import { parseTogether } from "./combine";
import { optional } from "./parse";

const packageClientSchema = z.object({
  VITE_POSTHOG_KEY: optional(z.string()),
  VITE_POSTHOG_HOST: optional(z.url()),
});

type PackageClientEnv = z.infer<typeof packageClientSchema>;

/**
 * The package's `VITE_` variables, and the application's own from
 * `src/start.env-client.ts` once that is registered as `clientEnv`.
 */
export type ClientEnv = PackageClientEnv &
  Omit<z.output<RegisteredClientEnv>, keyof PackageClientEnv>;

/**
 * The `VITE_` variables Vite inlines into the client build, validated: the
 * package's and the application's own. Safe on both sides. A value is fixed
 * when the app is built, so changing one means rebuilding, not restarting.
 */
export const clientEnv: ClientEnv = parseTogether(
  packageClientSchema,
  clientEnvSchema as z.ZodType | undefined,
  import.meta.env,
);
