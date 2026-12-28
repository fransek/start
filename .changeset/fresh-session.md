---
"@fransek/start": minor
"@fransek/create-start": minor
---

`requireUser({ fresh: true })`, and the same on `getUser` and `getAuthSession`, reads the session store instead of Better Auth's cookie cache, so a revoked session or role is refused on the next request rather than up to five minutes later. Use it for admin access and the like; it costs one session lookup per request.
