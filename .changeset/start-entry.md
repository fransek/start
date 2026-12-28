---
"@fransek/start": minor
"@fransek/create-start": minor
---

Add `createStartEntry({ app, onResponse? })` (`@fransek/start/server`), the whole of an app's `src/server.ts`: it builds the request context, serves the RPC client's calls in-process during server rendering, and adds the security headers. `onResponse` changes a response on its way out. The templates use it.

Existing apps can replace their `src/server.ts` with `export default createStartEntry({ app })`. The functions it is made of are still exported, so an entry written out by hand keeps working.
