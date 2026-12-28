import type z from "zod";

/**
 * `source` without its blank variables, which count as unset. The
 * application's schemas are then written in plain Zod: `z.string()` refuses a
 * blank value, and `.optional()` accepts one.
 */
export function withoutBlanks(source: Record<string, unknown>) {
  return Object.fromEntries(
    Object.entries(source).filter(([, value]) => value !== ""),
  );
}

/** One line for each problem, naming the variable but never its value. */
export function describeIssues(
  error: z.ZodError,
  source: Record<string, unknown>,
) {
  return error.issues.map((issue) => {
    const name = issue.path.join(".");
    // A check on the schema as a whole belongs to no one variable.
    if (!name) return issue.message;
    return `${name}: ${source[name] === undefined ? "missing" : issue.message}`;
  });
}

/** The error for an environment with `problems`, each listed once. */
export function invalidEnv(problems: string[]) {
  return new Error(
    [
      "Invalid environment variables:",
      ...[...new Set(problems)].map((problem) => `  ${problem}`),
      "See .env.example for what each one is for.",
    ].join("\n"),
  );
}
