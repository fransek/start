---
"@fransek/start": patch
---

With `analytics.requireConsent`, PostHog no longer starts in the browser until the visitor answers the consent prompt. Before, it captured no events but still requested its config and feature flags, with a random id for the visitor. A visitor who refuses is no longer identified either: when signed in, their id, name and email were still sent. Apps need no change.
