import z from "zod";

// The app's own `VITE_` variables, beside the package's in `clientEnv`. The
// browser loads this file, so it declares nothing of the server's.
export const clientEnvSchema = z.object({
  VITE_CONTACT_EMAIL: z.email().optional(),
});
