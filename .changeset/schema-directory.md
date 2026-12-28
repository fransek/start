---
"@fransek/start": minor
"@fransek/create-start": minor
---

The database schema can live in a directory without any config: the `start()` plugin looks for `src/db/schema.ts`, then `src/db/schema/index.ts`. Point `drizzle.config.ts` at `./src/db/schema/index.ts` when you move it.
