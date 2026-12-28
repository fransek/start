import type z from "zod";
import { describeIssues, invalidEnv, withoutBlanks } from "./problems";

/**
 * Parses `source` against the package's schema and the application's, if it
 * has one, throwing one error for the problems of both. Where both declare a
 * variable, both have to accept it and the value is the package's, whose own
 * code depends on its shape.
 */
export function parseTogether(
  packageSchema: z.ZodType,
  appSchema: z.ZodType | undefined,
  source: Record<string, unknown>,
): Record<string, unknown> {
  const env = withoutBlanks(source);
  const results = [appSchema, packageSchema].flatMap((schema) =>
    schema ? [schema.safeParse(env)] : [],
  );
  const problems = results.flatMap((result) =>
    result.success ? [] : describeIssues(result.error, env),
  );
  if (problems.length) throw invalidEnv(problems);
  return Object.assign({}, ...results.map((result) => result.data));
}
