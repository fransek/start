---
"@fransek/start": patch
---

Identify a signed-in visitor once per page load when an app passes an earlier `setAnalyticsConsent(true)` on every load. Each load asked for the session twice, and sometimes for PostHog's feature flags too.
