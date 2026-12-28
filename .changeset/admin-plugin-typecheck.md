---
"@fransek/start": patch
"@fransek/create-start": patch
---

Adding a Better Auth plugin that gives users required fields, such as `admin()`, no longer breaks the full template's typecheck: the fake user in `src/modules/todos/server/service.test.ts` is now asserted as `SessionUser`. In an existing app, make the same change there.
