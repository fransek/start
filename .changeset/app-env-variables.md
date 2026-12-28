---
"@fransek/start": minor
"@fransek/create-start": minor
---

An app can declare its own environment variables: server ones in `src/start.env.ts` (`serverEnvSchema`) and `VITE_` ones in `src/start.env-client.ts` (`clientEnvSchema`), each a Zod object. They are validated together with the package's, read from the same `serverEnv` and `clientEnv`, and typed once registered as `serverEnv` and `clientEnv` in `Register`. The Vite plugin's `envServer` and `envClient` options name other paths.

`fransek-start check-env` validates both files too, so a deploy that misses one of the app's variables fails with every problem listed.

A blank required variable is now reported as missing.
