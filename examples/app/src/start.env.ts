import z from "zod";

// The app's own server variables, beside the package's in `serverEnv`.
export const serverEnvSchema = z.object({
  GREETING: z.string().max(20).optional(),
});
