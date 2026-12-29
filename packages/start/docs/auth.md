# Auth

`@fransek/start/auth`

Email-and-password accounts through [Better Auth](https://www.better-auth.com),
with the session resolved on the server, so the first render already knows
who is signed in.

## Turning it on

Auth is off by default, and every request is a signed-out visitor's: `getUser`
answers `null`. To turn it on:

1. Install `better-auth`, `drizzle-orm`, `pg`, `@vercel/functions`,
   `@upstash/redis`, `resend`, `react-email` and `@react-email/render`. Redis
   and email stay off until their environment variables are set, but auth
   imports their packages.
2. Pass `auth: true` to the plugin: `start({ auth: true })`.
3. Add the Better Auth tables (`user`, `session`, `account`, `verification`)
   to `src/db/schema.ts`; see
   [`examples/app/src/db/schema.ts`](../../../examples/app/src/db/schema.ts).
   Register the schema and run the migrations; see [Database](db.md).
4. Mount Better Auth and the session endpoint on the API:

   ```ts
   // src/server/app.ts
   import { auth } from "@fransek/start/auth/instance";
   import { sessionController } from "@fransek/start/auth/session-controller";

   const routes = app
     .onError(errorHandler)
     .notFound(notFoundHandler)
     .use(csrf())
     .on(["GET", "POST"], "/auth/*", (c) => auth.handler(c.req.raw))
     .route("/session", sessionController)
     .route("/todos", todosController);
   ```

5. Put the session in router context, for `useSession` and the route guards:

   ```ts
   // src/routes/__root.tsx
   import { createRootRoute } from "@fransek/start/auth";

   export const Route = createRootRoute({
     beforeLoad: () => ({ origin: getOrigin() }),
     // …
   });
   ```

   `createRootRoute` and `createRootRouteWithContext` take the same options
   as the router's own and add `session`, the signed-in user or `null`, to
   every route's context. The root's own `beforeLoad` runs once the session
   is in and sees it in its context. The `context` option does not, because
   the router runs it before any `beforeLoad`. With the router's
   `createRootRoute` instead, `useSession` and the guards throw.

   In the browser a navigation answers with the session it last knew — the
   one the server rendered with, at first — and asks `/api/session` again in
   the background once a minute has passed, so no navigation waits on it.
   Only after `useReloadSession` does the next navigation wait for the
   server's answer, so a sign-in or sign-out never renders a page with the
   old session.

6. Set `BETTER_AUTH_SECRET` (32 characters or more) in production. With auth
   on, `DATABASE_URL` is checked at boot.

Auth sends its emails through [email](email.md), and keeps its rate limits and
verification tokens in [Redis](redis.md) when that is configured.

## Plugins and options

The application owns its Better Auth instances. Without the two files below
the package builds both with its defaults; with them, the application adds
[plugins](https://www.better-auth.com/docs/concepts/plugins) and changes
options. The admin plugin, say:

```ts
// src/start.auth.ts
import { createAuth } from "@fransek/start/auth/create";
import { admin } from "better-auth/plugins";

export const auth = createAuth({ plugins: [admin()] });
```

```ts
// src/start.auth-client.ts
import { createAuthClient } from "@fransek/start/auth/create-client";
import { adminClient } from "better-auth/client/plugins";

export const authClient = createAuthClient({ plugins: [adminClient()] });
```

Register both, beside the rest of `Register`, so the types follow the
plugins: `auth.api.banUser`, `authClient.admin.listUsers`, and `role` on
the user from `getUser`, `useSession` and the guards.

```ts
declare module "@fransek/start/app/register" {
  interface Register {
    auth: typeof import("./src/start.auth").auth;
    authClient: typeof import("./src/start.auth-client").authClient;
  }
}
```

- `createAuth(options)` takes Better Auth's own options. Its plugins run
  before the package's `tanstackStartCookies`, which Better Auth needs last.
  A section the package sets (`emailAndPassword`, `emailVerification`,
  `session`, `advanced`, `rateLimit`) is merged one level deep, so
  `session: { expiresIn }` keeps the cookie cache; `hooks.after` runs after
  the package's own; any other option replaces the package's.
- A plugin's tables and fields (the admin plugin's `user.role`, `banned`,
  `banReason`, `banExpires` and `session.impersonatedBy`) go in the
  application's `src/db/schema.ts`, then `db:generate` and `db:migrate`, as
  for any table. See
  [`examples/app/src/db/schema.ts`](../../../examples/app/src/db/schema.ts).
- The package reads the instances through the Vite plugin, so its own calls
  (`getUser`, `signOut`) use the application's. Code that may not import
  `src/start.*` files, such as the API server or a module, takes them from
  the package: `auth` from `@fransek/start/auth/instance` (server-only) and
  `authClient` from `@fransek/start/auth`.
- Import `createAuthClient` by path, never from the `@fransek/start/auth`
  barrel, which imports the application's client and so would be read
  before it exists.
- `start({ authServer, authClient })` points at other files.
- Outside `getUser`, the user is `SerializedSessionUser`: `SessionUser` as
  `/api/session` sends it, JSON, so a plugin's `Date` fields (`banExpires`)
  are ISO strings. That is what `getSession`, `useSession`, the root route's
  context and the guards hold, on the server render too. Parse one where it
  is used: `new Date(user.banExpires)`.

## On the server

Server-only, from `@fransek/start/auth/session`:

```ts
import { requireUser } from "@fransek/start/auth/session";

export async function getTodos() {
  const [error, user] = await requireUser();
  if (error) return Result.err(error);
  return await todosRepository.findByOwner(user.id);
}
```

- `getUser()`: the signed-in `SessionUser` (`{ id, name, email, image? }`,
  plus the fields the registered `auth`'s plugins add), or `null`, as a
  `Result`. A signed-out visitor is not a failure. The lookup is
  the request context's, so it runs once however many services ask.
- `requireUser()`: the same, but no session is an `AUTH` failure, a 401 once
  serialized.
- `getAuthSession()`: `{ user, session }`, or `null`, as a `Result`, for the
  session's own fields: when it expires, or the admin plugin's
  `impersonatedBy`. Same lookup as `getUser`.

All three may answer from Better Auth's cookie cache, so a session revoked
elsewhere, or a role taken away, can keep working for up to five minutes. That
is fine for most pages. Where it is not, such as deleting an account, pass
`{ fresh: true }` to read the session store instead. The [role
guards](#roles) always do.

```ts
const [error, user] = await requireUser({ fresh: true });
```

- It costs a lookup in the session store, once per request however many
  services ask, so leave it off where a few minutes' lag does no harm.
- It works the same in the API's in-process calls during server rendering,
  which read the page request's session.
- With [Redis](redis.md) configured, the session store is Redis, which holds a
  copy of the user. Better Auth updates that copy when it makes the change
  (`auth.api.setRole`, say). A role edited directly in the database is not
  seen until Better Auth next updates it, or the user signs in again.

`auth` (from `@fransek/start/auth/instance`) is the application's Better Auth
instance itself, for `auth.handler` and `auth.api`; see
[Plugins and options](#plugins-and-options). `authFeatures` (from
`@fransek/start/auth/create`) says what the sign-in page may
offer: `passwordReset` (off in production without email) and
`emailVerification` (on only where email reaches a real inbox).

## Roles

For users with a `role`, such as the [admin plugin](#plugins-and-options)
gives them. `roleGuard`, Hono middleware from `@fransek/start/auth/role-guard`
(server-only), closes a whole controller:

```ts
import { roleGuard } from "@fransek/start/auth/role-guard";

export const adminController = new Hono()
  .use(roleGuard("admin"))
  .get("/users", async (c) => response.json(c, await listUsers()));
```

A signed-out visitor gets a 401 and a user without the role a 403. Every
response is sent with `Cache-Control: private, no-store`, unless a handler
behind the guard sets its own.

`requireRole`, from `@fransek/start/auth/session` (server-only), is the same
check for a service. It is `requireUser` with a `FORBIDDEN` failure for a user
without the role:

```ts
const [error, user] = await requireRole(["admin", "editor"]);
if (error) return Result.err(error);
```

- Both take one role, or a list of which any one is enough. A user can hold
  several, in the admin plugin's comma-separated form or as a list.
- Both read the session fresh, so a role taken away stops working on the next
  request. The note on Redis [above](#on-the-server) applies.
- The roles are typed from the registered `auth`: the admin plugin's `roles`
  option, or its `"admin" | "user"`. Without that plugin they follow the app's
  own `role` field. An unknown role is a type error.
- `hasRole(user, role)`, from `@fransek/start/auth`, checks a user you already
  have. Use it in a component to hide a link, or on the server for a user
  found by the token a request carries instead of a session.

For pages, see [Pages for a role](#pages-for-a-role).

### The first admin

The admin plugin lets only an admin change roles, so the first one is made
from the command line, in the app's root:

```bash
pnpm exec fransek-start grant-admin ada@example.com
```

`--revoke` takes the role away again. An unverified email is refused, since
anyone can sign up with an address they don't own; pass `--allow-unverified`
if you know the account is theirs, as in development without email.

- It works on the database in `DATABASE_URL`, from the shell or else the app's
  `.env` files as development reads them, and prints which one that was. For a
  deployed app, set that app's `DATABASE_URL`, and its [Redis](redis.md)
  variables if it has them, in the shell: without those, users who are signed
  in keep the old role until they sign in again.
- With Redis it updates the user's signed-in sessions as well, so the [role
  guards](#roles) follow on the next request. Other reads can lag by [five
  minutes](#on-the-server).
- It adds the first of the plugin's `adminRoles` (`admin` by default) to the
  roles the user has. `--revoke` removes all of `adminRoles`, and a user with
  no role left gets the plugin's `defaultRole`.
- It loads `src/start.auth.ts` and what that imports with the `start()` plugin
  but none of the app's other Vite plugins.

## In components

```tsx
import { signOut, useReloadSession, useSession } from "@fransek/start/auth";
import { toast } from "@fransek/start/toast";

function Account() {
  const user = useSession();
  const reloadSession = useReloadSession();

  if (!user) return <Link to="/$locale/sign-in">Sign in</Link>;

  async function handleSignOut() {
    const [error] = await signOut();
    if (error) return toast.error(error);
    await reloadSession();
  }

  return <button onClick={() => void handleSignOut()}>Sign out</button>;
}
```

- `useSession()`: the signed-in user, or `null`, from the root route's
  context.
  There is no pending state: by the time anything renders, it is known.
- `useReloadSession()`: call its result after anything that changes who is
  signed in. It empties the [promise caches](cache.md) and the router's cache,
  optionally navigates (`reloadSession({ to: "/$locale", params })`), and
  reloads the routes. Changing the cookie alone tells the router nothing. A
  user who is signed in after the change is identified to analytics.
- `signOut()`: signs out and, once that succeeded, drops the analytics
  identity.
- `authClient`: the application's Better Auth browser client, for sign-in,
  sign-up and the rest of its API, its plugins' included.
- `processAuthRequest(request, options?)`: turns an `authClient` call into a
  `Result`. A rejection is a `NETWORK` error, an error answer `AUTH` (or
  `RATE_LIMITED` for a 429). Pass `messagesByCode` to localize the Better Auth
  error codes you expect, since its own messages are English only:

  ```ts
  const [error, data] = await processAuthRequest(
    authClient.signIn.email({ email, password }),
    {
      description: "Signing in",
      messagesByCode: {
        INVALID_EMAIL_OR_PASSWORD: {
          en: "Wrong email or password",
          sv: "Fel e-post eller lösenord",
        },
      },
    },
  );
  ```

- `getSession()`: asks the server who is signed in. In the browser it is
  cached for a minute; any failure degrades to signed-out. The root route
  calls it, so a route reads `context.session` instead.

## Protected pages

`requireSignedIn(options, { signIn })` is for a route's `beforeLoad`: it
returns `{ session }` with the signed-in user, so the page reads it without a
`null` check, or throws whatever `signIn` builds from the path the visitor
asked for. The app keeps its own sign-in route and search param, and the
router type-checks them:

```tsx
import { requireSignedIn } from "@fransek/start/auth";
import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/$locale/account")({
  beforeLoad: (options) =>
    requireSignedIn(options, {
      signIn: (returnTo) =>
        redirect({
          to: "/$locale/sign-in",
          params: options.params,
          search: { redirect: returnTo },
        }),
    }),
  component: () => <p>{Route.useRouteContext().session.email}</p>,
});
```

Put it in a layout route's `beforeLoad` to protect every page under it.

### Pages for a role

Pass `role` as well, one or a list, to open the page only to users who have
it:

```tsx
export const Route = createFileRoute("/$locale/admin")({
  beforeLoad: (options) =>
    requireSignedIn(options, {
      role: "admin",
      signIn: (returnTo) =>
        redirect({
          to: "/$locale/sign-in",
          params: options.params,
          search: { redirect: returnTo },
        }),
    }),
  component: Outlet,
});
```

A signed-in visitor without the role gets the not-found page, with a 404. To
do something else, return it from `forbidden`:
`forbidden: () => redirect({ to: "/$locale", params: options.params })`.

This only decides which page to show. The session it reads can be a few
minutes old, and the page's code is in the browser bundle, so guard the API
behind the page with `roleGuard` or `requireRole`. The route's `head` still
runs for a visitor who gets the 404, so keep anything private out of its title.

### The sign-in page

The sign-in page reads the path back with `returnPath(value, current?)`, which
answers it only when it stays on this site: an absolute URL,
`//evil.example`, `/\evil.example` and the like are `undefined`, so the
parameter cannot be used as an open redirect. Pass the sign-in page's own
pathname as `current` to drop a path back to it as well. Then send a
signed-in visitor on with `redirectSignedIn(options, { home })`, which throws
what `home` builds for a signed-in visitor, and go there after signing in:

```tsx
export const Route = createFileRoute("/$locale/sign-in")({
  validateSearch: z.object({
    redirect: z.string().optional().catch(undefined),
  }),
  beforeLoad: (options) => {
    const { params, search, location } = options;
    const returnTo = returnPath(search.redirect, location.pathname);
    redirectSignedIn(options, {
      home: () =>
        returnTo
          ? redirect({ href: returnTo })
          : redirect({ to: "/$locale", params }),
    });
    return { returnTo };
  },
});

// After a successful sign-in:
await reloadSession(returnTo ? { href: returnTo } : { to: "/$locale", params });
```

The full `create-start` template does all of this for its account page.

## Behaviour worth knowing

| Constant                              | Value  | What it limits                                                                                                                                                                            |
| ------------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `RESET_TOKEN_TTL_SECONDS`             | 1 hour | How long a password-reset link works. The email quotes it.                                                                                                                                |
| `VERIFICATION_EMAIL_INTERVAL_SECONDS` | 60 s   | The shortest gap between two verification emails to one address.                                                                                                                          |
| `SESSION_COOKIE_CACHE_SECONDS`        | 5 min  | How long a session is trusted from the signed cookie, and so how long a session revoked elsewhere keeps working on a device that cached it. `{ fresh: true }` [skips it](#on-the-server). |

- Signing up with an address that already has an account answers as if it
  worked, and mails the owner instead, so the form cannot reveal who has an
  account.
- Emails are sent after the response, so their timing reveals nothing either.
- Rate limiting is always on, counted in Redis when configured and in memory
  otherwise (per instance, on Vercel).
- A password reset revokes every session, and clears the caller's cookie
  cache.
- Better Auth logs through the package's [log](log.md).

`allowOncePer(key, seconds)` (from `@fransek/start/auth/throttle`) is the
throttle behind the verification email limit, for other places that need one:
true for the first caller in each window. A Redis failure allows the call.

`redisSecondaryStorage(redis)` is the Better Auth secondary storage on Redis
that auth uses, with its keys under `better-auth:`.

## The emails

`verificationEmail`, `resetPasswordEmail` and `existingAccountEmail` (from
`@fransek/start/auth/emails`) build the three messages, in the locale of the
request that triggered them. Their strings are the `emails`
[translations](app.md#translations), and their layout is `LinkEmail`, which an
application can [replace](app.md#swapping-components).
