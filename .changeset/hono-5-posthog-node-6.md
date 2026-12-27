---
"@fransek/start": minor
"@fransek/create-start": minor
---

Support Hono 5, posthog-node 6 and @vercel/functions 4. Hono 4 and @vercel/functions 3 still work; scaffolded apps start on the new majors.

**Breaking:** an application that uses analytics needs posthog-node 6, since 5 and 6 take an exception's distinct id and properties in different ways. Error reports from the server now use the new form.

`analyticsMiddleware` finds a request's route in a way that works in both Hono majors: under Hono 5 it would have recorded every request as `/api/*`. A request that a middleware turns away, such as a 403 from an admin check, is now recorded under the route it asked for rather than the middleware's pattern.

### Migrating

1. Upgrade `posthog-node` to `^6.13.1`.
2. If you call `phServerClient.captureException` or `captureExceptionImmediate` yourself, pass an options object:

   ```diff
   -phServerClient.captureException(error, distinctId, properties);
   +phServerClient.captureException(error, { distinctId, properties });
   ```
