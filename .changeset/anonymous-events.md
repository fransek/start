---
"@fransek/start": minor
"@fransek/create-start": minor
---

`captureAnonymousEvent(event, properties?)` from `@fransek/start/analytics/anonymous` sends a server event that cannot be tied to a person: a random distinct id per event, no person profile, no location. It stays alive on Vercel until the event is sent, and returns a `Result` that says whether PostHog took it. Leave the route out of the `api_request` log too, with `createAnalyticsMiddleware({ skip })`, or the two can be matched by time.
