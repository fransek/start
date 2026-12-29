---
"@fransek/start": minor
"@fransek/create-start": minor
---

`createLoader(fn, { cache })` from `@fransek/start/api` turns an API client function into a loader a route can call. Declare it in a file of its own, such as a module's `lib/loader.ts`: the router keeps loaders in the bundle every page loads, so a route calling `Module.loader` puts the whole module there.

`createModule`'s `loader` and `cache` options, `Module.loader` and the `ModuleCache` type still work but are deprecated. To move over, wrap the client function with `createLoader`, call that in the route, and drop both options. A module's retry now reloads the route whenever the module is given `data`, whether or not it has a loader.
