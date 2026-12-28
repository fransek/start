---
"@fransek/start": minor
"@fransek/create-start": minor
---

Add role guards, for one role or a list of which any one is enough, typed from the roles the registered `auth` defines:

- `roleGuard("admin")` (`@fransek/start/auth/role-guard`) is Hono middleware that answers 401 signed out and 403 without the role, with `Cache-Control: private, no-store`.
- `requireRole("admin")` (`@fransek/start/auth/session`) is the same check for services. Both read a fresh session, so a role taken away stops working on the next request.
- `requireSignedIn(options, { signIn, role: "admin" })` opens a page only to users with the role. Others get the not-found page, or what `forbidden` returns.
- `hasRole(user, "admin")` (`@fransek/start/auth`) checks a user you already have.
