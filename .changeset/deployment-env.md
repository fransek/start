---
"@fransek/start": minor
"@fransek/create-start": minor
---

Add `deploymentEnv` to `@fransek/start/env`: `"development"` under the dev server, `"preview"` in a build for a Vercel preview and `"production"` in any other build, one run locally included. The Vite plugin fixes it at build, so the server and the browser agree, and dev-only code is left out of a production bundle. `import.meta.env.DEPLOYMENT_ENV` holds the same value, for leaving out a dynamic import's chunk too.
