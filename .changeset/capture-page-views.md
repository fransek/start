---
"@fransek/start": minor
---

PostHog captures page views: the page a visit starts on, and every client-side navigation to another path. They were turned off, so PostHog's web analytics had nothing to show. Expect more events in PostHog; an app that sends its own `$pageview` should stop doing so.
