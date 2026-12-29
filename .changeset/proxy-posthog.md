---
"@fransek/start": minor
"@fransek/create-start": minor
---

Send the browser's PostHog requests through the app's own domain, at `/api/relay`, so adblockers no longer drop events. `createStartEntry` passes them on to PostHog without the app's cookies. It is on wherever analytics is and `VITE_POSTHOG_HOST` is unset or a PostHog Cloud host. Events then use the app's hosting, on Vercel a function call per batch. `analytics.proxy` in `start.config.ts` changes the path, or turns it off with `false`.

**Breaking:** an app with a server entry written by hand, rather than with `createStartEntry`, stops receiving browser events until it serves that path.

### Migrating

Only for a `src/server.ts` that does not use `createStartEntry`. Either call `proxyAnalytics` before the app's handler:

```diff
+import { proxyAnalytics } from "@fransek/start/analytics/proxy";

-const response = await handler.fetch(request, { context });
+const response = await (proxyAnalytics(request) ??
+  handler.fetch(request, { context }));
```

or keep sending to PostHog directly:

```diff
 // start.config.ts
 defineConfig({
+  analytics: { proxy: false },
 });
```
