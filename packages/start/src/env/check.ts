import type z from "zod";
import { describeIssues, invalidEnv, withoutBlanks } from "./problems";
import type { EnvFeatures } from "./server-schema";
import { packageServerSchema } from "./server-schema";

export interface CheckEnvOptions {
  features: EnvFeatures;
  /** The server's environment, and the application's `serverEnvSchema`. */
  server: { source: Record<string, unknown>; schema?: z.ZodType };
  /** What Vite exposes to the browser, and the application's `clientEnvSchema`. */
  client: { source: Record<string, unknown>; schema?: z.ZodType };
}

/**
 * Validates everything a production build of the application needs, throwing
 * one error that lists every problem on either side. What
 * `fransek-start check-env` runs.
 */
export function checkEnv({ features, server, client }: CheckEnvOptions) {
  const checks: [z.ZodType | undefined, Record<string, unknown>][] = [
    // Also covers the package's own `VITE_` variables, which the server reads.
    [packageServerSchema(true, features), server.source],
    [server.schema, server.source],
    [client.schema, client.source],
  ];
  const problems = checks.flatMap(([schema, source]) => {
    if (!schema) return [];
    const env = withoutBlanks(source);
    const result = schema.safeParse(env);
    return result.success ? [] : describeIssues(result.error, env);
  });
  if (problems.length) throw invalidEnv(problems);
}
