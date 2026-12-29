---
"@fransek/start": patch
---

Set `window.posthog` in development and on preview deployments, so PostHog's debugging extensions find the client. It is left out in production.
