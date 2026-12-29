---
"@fransek/start": patch
---

Users are identified in PostHog as soon as they sign in. `useReloadSession` now identifies whoever is signed in after the change, where before a user stayed anonymous until the next full page load. Apps that call `useReloadSession` after a sign-in need no change.
