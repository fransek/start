---
"@fransek/start": minor
---

PostHog loads after the page has hydrated instead of with it, which takes about 117 kB gzipped off the JavaScript every page starts with. Identifying a user, answering the consent prompt, captured errors and events sent through `usePostHog` before then are held and passed on in order.

An app that uses PostHog's React hooks has to import them from `@posthog/react/slim`. The main entry still works, but imports `posthog-js` and puts it back in the bundle. Until PostHog has loaded, reading from the client `usePostHog` returns, such as `get_distinct_id()`, gives `undefined`.
