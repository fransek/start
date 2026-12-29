---
"@fransek/start": minor
---

Record page views in PostHog, on the first load and on every navigation. They were turned off before. An app that captures `$pageview` itself should stop, or each one is counted twice.
