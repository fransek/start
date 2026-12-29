---
"@fransek/start": minor
"@fransek/create-start": minor
---

Send the browser's PostHog requests through the app's own domain, at `/api/relay`, so adblockers no longer drop events. The `start()` plugin adds the Nitro route rules that pass them on to PostHog, without the app's cookies. It is on wherever analytics is, in an app with the `nitro()` plugin and with `VITE_POSTHOG_HOST` unset or a PostHog Cloud host. Events then use the app's hosting, on Vercel a function call per batch. `start({ analyticsProxy })` changes the path, or turns it off with `false`.
