---
"@fransek/create-start": minor
---

Apps are now made of features that contain modules. A feature is a directory in `src/features`, which replaces `src/modules`, and owns everything about one subject. A module is a component wrapped with `createModule`, and a feature can have several, for parts that load and fail on their own, each in its own directory under the feature's `modules/`. The templates, their lint rules and the agent skills use the new names.

The `start-architecture` and `start-module` skills also say how to choose where shared state lives: the URL for what the user is looking at, then the page, an event for something that happened, and a shared store last. They used to suggest an event bus first.

**Migrating:** nothing breaks if an existing app keeps `src/modules`, but the updated skills describe `src/features`. To move over:

1. Rename the directory: `git mv src/modules src/features`.
2. Replace `/modules/` with `/features/` in the import paths of `src/routes` and `src/server/app.ts`, and in any other file that names the directory.
3. Replace `eslint.config.js` with the template's, keeping your own changes. Its `feature` and `module` elements, and the policies for them, take the place of the old `module` element. Without this, the rule that keeps features apart stops applying.
4. Update the skills with `npx skills add fransek/start`.
