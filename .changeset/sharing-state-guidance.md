---
"@fransek/create-start": minor
---

Apps are now made of features that contain modules. A feature is a directory in `src/features`, which replaces `src/modules`, and owns everything about one subject. A module is a component wrapped with `createModule`, and a feature can have several, for parts that load and fail on their own. The templates, their lint rules and the agent skills use the new names.

The `start-architecture` and `start-module` skills also say how to choose where shared state lives: the URL for what the user is looking at, then the page, an event for something that happened, and a shared store last. They used to suggest an event bus first.

**Migrating:** nothing breaks if an existing app keeps `src/modules`, but the updated skills describe `src/features`. To move over:

1. Rename the directory: `git mv src/modules src/features`.
2. Replace `/modules/` with `/features/` in the import paths of `src/routes` and `src/server/app.ts`, and in any other file that names the directory.
3. In `eslint.config.js`, rename the `module` element, or the rule that keeps features apart stops applying:

   ```diff
   - { type: "module", pattern: "src/modules/*", partialMatch: false },
   + { type: "feature", pattern: "src/features/*", partialMatch: false },
   ```

   Then change `"module"` to `"feature"` in the policies below it.

4. Update the skills with `npx skills add fransek/start`.
