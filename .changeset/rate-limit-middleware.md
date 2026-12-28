---
"@fransek/start": minor
"@fransek/create-start": minor
---

Add `rateLimit({ name, limit, window, key? })` (`@fransek/start/security/rate-limit`), Hono middleware that answers a client over its limit with a `RATE_LIMITED` error and a `Retry-After` header. It counts by client address unless `key` says otherwise, in Redis when it is configured and in memory per instance otherwise. `createRateLimiter` in the same file is the counter on its own, for services and for giving a slot back when the work fails, and `getClientAddress` (`@fransek/start/security/client-address`) is the address it counts by.

The full template limits its API to 300 requests a minute per address, apart from the health check and Better Auth's endpoints.

The docs and agent skills now list the email and Redis packages among what auth needs installed.
