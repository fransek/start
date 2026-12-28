---
"@fransek/start": minor
"@fransek/create-start": minor
---

`fransek-start grant-admin <email>` makes a user an admin, for apps with Better Auth's admin plugin, which has no way to make the first one. `--revoke` takes the role away. An unverified email is refused unless you pass `--allow-unverified`, since anyone can sign up with an address they don't own.

It loads the app's own Better Auth instance, so it follows the plugin's `adminRoles` and `defaultRole`, and updates the copies of the user that signed-in sessions keep in Redis.
