# @fransek/start

## 0.12.3

### Patch Changes

- [#108](https://github.com/fransek/start/pull/108) [`0699c6b`](https://github.com/fransek/start/commit/0699c6b78da7b550e09403d69d2c986528789b38) Thanks [@fransek](https://github.com/fransek)! - Identify a signed-in visitor once per page load when an app passes an earlier `setAnalyticsConsent(true)` on every load. Each load asked for the session twice, and sometimes for PostHog's feature flags too.

## 0.12.2

### Patch Changes

- [#106](https://github.com/fransek/start/pull/106) [`0331642`](https://github.com/fransek/start/commit/0331642e324489825c5d112872bcb10d9e9529c9) Thanks [@fransek](https://github.com/fransek)! - Send every PostHog event to `/api/relay/events`. The first ones on a page went to `/api/relay/e/`, a path of PostHog's that a blocklist could take up.

## 0.12.1

### Patch Changes

- [#103](https://github.com/fransek/start/pull/103) [`cc493f4`](https://github.com/fransek/start/commit/cc493f46cec47d4f30b5fdaf5c2c832bea437f03) Thanks [@fransek](https://github.com/fransek)! - With `analytics.requireConsent`, PostHog no longer starts in the browser until the visitor answers the consent prompt. Before, it captured no events but still requested its config and feature flags, with a random id for the visitor. A visitor who refuses is no longer identified either: when signed in, their id, name and email were still sent. Apps need no change.

## 0.12.0

### Minor Changes

- [#100](https://github.com/fransek/start/pull/100) [`ee485f5`](https://github.com/fransek/start/commit/ee485f5e0b243c8ffa91711460750ffc5c7b4896) Thanks [@fransek](https://github.com/fransek)! - The templates bundle Inter with the app through `@fontsource-variable/inter`, and preload it, instead of importing it from Google Fonts. Visitors' IP addresses no longer go to Google, and the first render no longer waits for a stylesheet from another domain.

  **Breaking:** the content security policy no longer allows `fonts.googleapis.com` and `fonts.gstatic.com`. An app that loads Google Fonts falls back to its system font in production, so before upgrading, install the font's [Fontsource](https://fontsource.org) package and import that in `src/styles.css` instead. For Inter, import `@fontsource-variable/inter` and name the family `"Inter Variable"`. To keep Google Fonts, add its hosts in `onResponse`, as the security docs show.

- [#102](https://github.com/fransek/start/pull/102) [`ae12027`](https://github.com/fransek/start/commit/ae120273184490ac4a4ea3def2ee07a86c43e635) Thanks [@fransek](https://github.com/fransek)! - Record page views in PostHog, on the first load and on every navigation. They were turned off before. An app that captures `$pageview` itself should stop, or each one is counted twice.

- [#102](https://github.com/fransek/start/pull/102) [`ae12027`](https://github.com/fransek/start/commit/ae120273184490ac4a4ea3def2ee07a86c43e635) Thanks [@fransek](https://github.com/fransek)! - Send the browser's PostHog requests through the app's own domain, at `/api/relay`, so adblockers no longer drop events. The `start()` plugin adds the Nitro route rules that pass them on to PostHog, without the app's cookies. It is on wherever analytics is, in an app with the `nitro()` plugin and with `VITE_POSTHOG_HOST` unset or a PostHog Cloud host. Events then use the app's hosting, on Vercel a function call per batch. `start({ analyticsProxy })` changes the path, or turns it off with `false`.

## 0.11.0

### Minor Changes

- [#95](https://github.com/fransek/start/pull/95) [`fa01eac`](https://github.com/fransek/start/commit/fa01eac8a8da04f8d397c7c9ae2eed23569e2278) Thanks [@fransek](https://github.com/fransek)! - `createLoader(fn, { cache })` from `@fransek/start/api` turns an API client function into a loader a route can call. Declare it in a file of its own, such as a module's `lib/loader.ts`: the router keeps loaders in the bundle every page loads, so a route calling `Module.loader` puts the whole module there.

  `createModule`'s `loader` and `cache` options, `Module.loader` and the `ModuleCache` type still work but are deprecated. To move over, wrap the client function with `createLoader`, call that in the route, and drop both options. A module's retry now reloads the route whenever the module is given `data`, whether or not it has a loader.

### Patch Changes

- [#96](https://github.com/fransek/start/pull/96) [`57829fb`](https://github.com/fransek/start/commit/57829fbcfa4a7a0b527914b3cc566cb62d1e7e50) Thanks [@fransek](https://github.com/fransek)! - Users are identified in PostHog as soon as they sign in. `useReloadSession` now identifies whoever is signed in after the change, where before a user stayed anonymous until the next full page load. Apps that call `useReloadSession` after a sign-in need no change.

## 0.10.0

### Minor Changes

- [#93](https://github.com/fransek/start/pull/93) [`4b43902`](https://github.com/fransek/start/commit/4b439024589b4cb5fef9475b9a254820a83b2148) Thanks [@fransek](https://github.com/fransek)! - `useTheme()` from `@fransek/start/theme` returns the theme on screen, `light` or `dark`, and a setter, for a theme switch without a system option. Under `auto` it is the system's theme and updates as that changes, until the visitor picks one. `resolveThemeMode(mode)` does the same outside React, and `followSystemTheme` takes a callback.

## 0.9.0

### Minor Changes

- [#88](https://github.com/fransek/start/pull/88) [`3135d95`](https://github.com/fransek/start/commit/3135d95b31caca1d87a28573b969f82aa00894c5) Thanks [@fransek](https://github.com/fransek)! - `captureAnonymousEvent(event, properties?)` from `@fransek/start/analytics/anonymous` sends a server event that cannot be tied to a person: a random distinct id per event, no person profile, no location. It stays alive on Vercel until the event is sent, and returns a `Result` that says whether PostHog took it. Leave the route out of the `api_request` log too, with `createAnalyticsMiddleware({ skip })`, or the two can be matched by time.

- [#89](https://github.com/fransek/start/pull/89) [`b5a0d15`](https://github.com/fransek/start/commit/b5a0d15b3eeed361fec8405ebbe707804c59b05c) Thanks [@fransek](https://github.com/fransek)! - Add `deploymentEnv` to `@fransek/start/env`: `"development"` under the dev server, `"preview"` in a build for a Vercel preview and `"production"` in any other build, one run locally included. The Vite plugin fixes it at build, so the server and the browser agree, and dev-only code is left out of a production bundle. `import.meta.env.DEPLOYMENT_ENV` holds the same value, for leaving out a dynamic import's chunk too.

- [#90](https://github.com/fransek/start/pull/90) [`8cef9dc`](https://github.com/fransek/start/commit/8cef9dc8231f4c2a7e56a05baf495f86858719e7) Thanks [@fransek](https://github.com/fransek)! - `fransek-start grant-admin <email>` makes a user an admin, for apps with Better Auth's admin plugin, which has no way to make the first one. `--revoke` takes the role away. An unverified email is refused unless you pass `--allow-unverified`, since anyone can sign up with an address they don't own.

  It loads the app's own Better Auth instance, so it follows the plugin's `adminRoles` and `defaultRole`, and updates the copies of the user that signed-in sessions keep in Redis.

- [#87](https://github.com/fransek/start/pull/87) [`03829a2`](https://github.com/fransek/start/commit/03829a2d69253ffe59a044e40d821e28f116e0fb) Thanks [@fransek](https://github.com/fransek)! - The database schema can live in a directory without any config: the `start()` plugin looks for `src/db/schema.ts`, then `src/db/schema/index.ts`. Point `drizzle.config.ts` at `./src/db/schema/index.ts` when you move it.

### Patch Changes

- [#92](https://github.com/fransek/start/pull/92) [`ee24e49`](https://github.com/fransek/start/commit/ee24e4954152821593e229abba116b4cf4df7ee1) Thanks [@fransek](https://github.com/fransek)! - Adding a Better Auth plugin that gives users required fields, such as `admin()`, no longer breaks the full template's typecheck: the fake user in `src/modules/todos/server/service.test.ts` is now asserted as `SessionUser`. In an existing app, make the same change there.

## 0.8.0

### Minor Changes

- [#76](https://github.com/fransek/start/pull/76) [`c7cda9e`](https://github.com/fransek/start/commit/c7cda9e249f0d20874f777dd4c3c6b3263ceaf99) Thanks [@fransek](https://github.com/fransek)! - `createAnalyticsMiddleware({ skip })` from `@fransek/start/analytics/middleware` leaves the requests `skip` matches out of the `api_request` log, without moving the route ahead of CORS, CSRF and the body limit. `analyticsMiddleware` is unchanged.

  evercatch 0.15 is now supported beside 0.14, and scaffolded apps start on it.

  The templates render the page in one stacking context, so a dialog covers the sticky header without a z-index of its own. Their Dependabot config keeps `@tanstack/*` and `@fransek/*` out of the routine groups, which being listed first did not guarantee.

- [#86](https://github.com/fransek/start/pull/86) [`356f938`](https://github.com/fransek/start/commit/356f938ec15a8314944ee8878a8198ec7be867b5) Thanks [@fransek](https://github.com/fransek)! - An app can declare its own environment variables: server ones in `src/start.env.ts` (`serverEnvSchema`) and `VITE_` ones in `src/start.env-client.ts` (`clientEnvSchema`), each a Zod object. They are validated together with the package's, read from the same `serverEnv` and `clientEnv`, and typed once registered as `serverEnv` and `clientEnv` in `Register`. The Vite plugin's `envServer` and `envClient` options name other paths.

  `fransek-start check-env` validates both files too, so a deploy that misses one of the app's variables fails with every problem listed.

  A blank required variable is now reported as missing.

- [#80](https://github.com/fransek/start/pull/80) [`3bdbaf6`](https://github.com/fransek/start/commit/3bdbaf681b133e6473d23000facf112cccae9aec) Thanks [@fransek](https://github.com/fransek)! - Require `@fransek/form` 0.13.1, where changing a field and blurring it in one event keeps the change. Before, the blur wrote back the old value.

  **Breaking:** `useFormControl` no longer takes a second argument, and `UseFormControlOptions` is gone. Its one option, `deferBlur`, only worked around that bug: remove it from your calls.

- [#82](https://github.com/fransek/start/pull/82) [`bffcb1e`](https://github.com/fransek/start/commit/bffcb1ed651e318c922f582222afe63f1aafa37b) Thanks [@fransek](https://github.com/fransek)! - `requireUser({ fresh: true })`, and the same on `getUser` and `getAuthSession`, reads the session store instead of Better Auth's cookie cache, so a revoked session or role is refused on the next request rather than up to five minutes later. Use it for admin access and the like; it costs one session lookup per request.

- [#78](https://github.com/fransek/start/pull/78) [`92f742a`](https://github.com/fransek/start/commit/92f742abc0b07845c68a5080c618794db19bfe8e) Thanks [@fransek](https://github.com/fransek)! - Add `rateLimit({ name, limit, window, key? })` (`@fransek/start/security/rate-limit`), Hono middleware that answers a client over its limit with a `RATE_LIMITED` error and a `Retry-After` header. It counts by client address unless `key` says otherwise, in Redis when it is configured and in memory per instance otherwise. `createRateLimiter` in the same file is the counter on its own, for services and for giving a slot back when the work fails, and `getClientAddress` (`@fransek/start/security/client-address`) is the address it counts by.

  The full template limits its API to 300 requests a minute per address, apart from the health check and Better Auth's endpoints.

  The docs and agent skills now list the email and Redis packages among what auth needs installed.

- [#85](https://github.com/fransek/start/pull/85) [`00b1d3f`](https://github.com/fransek/start/commit/00b1d3f6de1272a16b6a90fb5607d4a27730718a) Thanks [@fransek](https://github.com/fransek)! - Add role guards, for one role or a list of which any one is enough, typed from the roles the registered `auth` defines:

  - `roleGuard("admin")` (`@fransek/start/auth/role-guard`) is Hono middleware that answers 401 signed out and 403 without the role, with `Cache-Control: private, no-store`.
  - `requireRole("admin")` (`@fransek/start/auth/session`) is the same check for services. Both read a fresh session, so a role taken away stops working on the next request.
  - `requireSignedIn(options, { signIn, role: "admin" })` opens a page only to users with the role. Others get the not-found page, or what `forbidden` returns.
  - `hasRole(user, "admin")` (`@fransek/start/auth`) checks a user you already have.

- [#81](https://github.com/fransek/start/pull/81) [`33a61cc`](https://github.com/fransek/start/commit/33a61cc0da30d7506f5f306db5294da43bf6109c) Thanks [@fransek](https://github.com/fransek)! - Add `runQueryRow(description, query, { context, notFound })` to `@fransek/start/db`, for a query about a single row, such as an insert or a write by id with `.returning()`. It returns the row rather than an array, and turns no row into an error: `NOT_FOUND` with `notFound` as its internal message, or `DATABASE` when `notFound` is left out. The full template's todos use it.

  **Breaking:** `runQuery` takes its context in an options object, like `runQueryRow`.

  ### Migrating
  1. Wrap the third argument of each `runQuery` call that passes one:

     ```diff
      runQuery(
        "Getting todos",
        db.query.todos.findMany({ where: eq(todos.userId, userId) }),
     -  { userId },
     +  { context: { userId } },
      );
     ```

     The type checker flags an object literal that is not wrapped. Look for a context passed as a variable yourself, since one typed as `object` still compiles and would be dropped from the logs.

  2. Optionally, replace a `runQuery` whose caller reads `rows.at(0)` and builds an error when it is missing:

     ```diff
     -const [error, rows] = await runQuery("Updating todo", query, { id });
     -if (error) return Result.err(error);
     -const todo = rows.at(0);
     -if (!todo) return Result.err(new AppError("Todo not found", AppError.Type.NOT_FOUND));
     -return Result.ok(todo);
     +return await runQueryRow("Updating todo", query, {
     +  context: { id },
     +  notFound: "Todo not found",
     +});
     ```

- [#84](https://github.com/fransek/start/pull/84) [`c9237cf`](https://github.com/fransek/start/commit/c9237cf695ed8f7a9ebc10b9e6b1ca83e59aabf5) Thanks [@fransek](https://github.com/fransek)! - Add `createStartEntry({ app, onResponse? })` (`@fransek/start/server`), the whole of an app's `src/server.ts`: it builds the request context, serves the RPC client's calls in-process during server rendering, and adds the security headers. `onResponse` changes a response on its way out. The templates use it.

  Existing apps can replace their `src/server.ts` with `export default createStartEntry({ app })`. The functions it is made of are still exported, so an entry written out by hand keeps working.

- [#83](https://github.com/fransek/start/pull/83) [`ad63b0d`](https://github.com/fransek/start/commit/ad63b0d8bba5098d314352bd3fb671cccc740ad2) Thanks [@fransek](https://github.com/fransek)! - Add `useThemeMode()` (`@fransek/start/theme`), the state behind a theme switcher: `const [mode, setMode] = useThemeMode()`. The mode is `null` until hydrated, setting one applies and stores it, and every caller shares one mode and one subscription to the system's scheme. `ThemeMode` is now exported from `@fransek/start/theme` as well as `@fransek/start/config`.

  A browser that blocks `localStorage` no longer makes reading or storing the mode throw.

  The templates' theme toggles use the hook, in place of a store and effects of their own.

## 0.7.0

### Minor Changes

- [#74](https://github.com/fransek/start/pull/74) [`e399d0f`](https://github.com/fransek/start/commit/e399d0f6e29bc3b91762a11d93811190c5fc2666) Thanks [@fransek](https://github.com/fransek)! - New `@fransek/start/form` area: form components that bind a `@fransek/form` field to its `@fransek/ui` control, so a form uses one component per control instead of a `Field` with a render prop. There is one each for `Input`, `Textarea`, `NumberField`, `OTPField`, `Checkbox`, `CheckboxGroup`, `RadioGroup`, `Switch`, `Slider`, `Select`, `Combobox` and `Autocomplete`, named `FormInput` and so on, and `useFormControl` binds a control of your own the same way. `@fransek/form` is a new optional peer dependency, needed only by apps that import the area.

  The templates' forms use `FormInput`. Their fields are now read-only while the form submits.

- [#75](https://github.com/fransek/start/pull/75) [`b011024`](https://github.com/fransek/start/commit/b011024ac5898bca5cd4631eda88a9eba2fd9373) Thanks [@fransek](https://github.com/fransek)! - Support Hono 5, posthog-node 6 and @vercel/functions 4. Hono 4 and @vercel/functions 3 still work; scaffolded apps start on the new majors.

  **Breaking:** an application that uses analytics needs posthog-node 6, since 5 and 6 take an exception's distinct id and properties in different ways. Error reports from the server now use the new form.

  `analyticsMiddleware` finds a request's route in a way that works in both Hono majors: under Hono 5 it would have recorded every request as `/api/*`. A request that a middleware turns away, such as a 403 from an admin check, is now recorded under the route it asked for rather than the middleware's pattern.

  ### Migrating
  1. Upgrade `posthog-node` to `^6.13.1`.
  2. If you call `phServerClient.captureException` or `captureExceptionImmediate` yourself, pass an options object:

     ```diff
     -phServerClient.captureException(error, distinctId, properties);
     +phServerClient.captureException(error, { distinctId, properties });
     ```

- [#71](https://github.com/fransek/start/pull/71) [`e698f44`](https://github.com/fransek/start/commit/e698f440e47252e382cf08478ad63f818cd97c13) Thanks [@fransek](https://github.com/fransek)! - **Breaking:** `/api/session` sends the user as plain JSON, without the `dates` list, and the browser no longer turns any field back into a `Date`. `getSession`, `navigationSession`, `useSession`, the root route's `session` context and the guards are typed as the new `SerializedSessionUser` from `@fransek/start/auth/session`, which is `SessionUser` with its `Date` fields as ISO strings. That type now matches what Hono's RPC client sees on the wire. The server render gets the same strings as the browser, since it also reads the session through `/api/session`. `getUser()` and `SessionUser` on the server are unchanged. `getSession`'s published type also includes the registered plugins' fields now (`role`, `banExpires`), which it had lost. `serializeSession`, `reviveSession` and `SerializedSession` are removed.

  ### Migrating
  1. Where a component or route takes the user from `useSession` or a guard, type it as `SerializedSessionUser`:

     ```diff
     -import type { SessionUser } from "@fransek/start/auth/session";
     +import type { SerializedSessionUser } from "@fransek/start/auth/session";

      export interface AccountProps extends ModuleProps<"div"> {
     -  user: SessionUser;
     +  user: SerializedSessionUser;
      }
     ```

  2. Parse a plugin's date field where it is used:

     ```diff
      const user = useSession();
     -const bannedUntil = user?.banExpires;
     +const bannedUntil = user?.banExpires && new Date(user.banExpires);
     ```

## 0.6.0

### Minor Changes

- [#69](https://github.com/fransek/start/pull/69) [`a86f3bb`](https://github.com/fransek/start/commit/a86f3bb7b572b92661c0b3141a5752ccbc5b8773) Thanks [@fransek](https://github.com/fransek)! - Add `analytics.requireConsent` to the config and `setAnalyticsConsent` to `@fransek/start/analytics`, so an application with a cookie banner can hold PostHog in the browser until the visitor answers, and keep it cookieless after a refusal.

## 0.5.0

### Minor Changes

- [#66](https://github.com/fransek/start/pull/66) [`c622768`](https://github.com/fransek/start/commit/c622768b450fae624c3fcb4fd616fcb82a9ee724) Thanks [@fransek](https://github.com/fransek)! - **Breaking:** the application owns its Better Auth instances, so it can add plugins (such as `admin`). `createAuth(options)` from `@fransek/start/auth/create` builds the server instance with the package's defaults and merges the application's Better Auth options in: plugins run before `tanstackStartCookies`, the sections the package sets (`session`, `emailAndPassword`, …) merge one level deep, and `hooks.after` runs after the package's own. `createAuthClient(options)` from `@fransek/start/auth/create-client` builds the browser client. The application exports them as `auth` from `src/start.auth.ts` and `authClient` from `src/start.auth-client.ts` (the plugin's `authServer` and `authClient` options change the paths); without those files the package builds its own, as before. Register them as `auth` and `authClient` to type `auth.api`, `authClient` and `SessionUser` with the plugins' endpoints and fields. `@fransek/start/auth/auth` is now `@fransek/start/auth/create`, and it no longer exports `auth`: mount `auth.handler` from `@fransek/start/auth/instance`. A plugin's tables and fields go in the application's own schema. The full template ships both files.

  `getAuthSession()` from `@fransek/start/auth/session` returns the user and the Better Auth session, with the plugins' fields on both. The request context's `user` is now `session` (`sessionFromRequest`), which `getUser` derives from. `/api/session` names the user's `Date` fields, so `getSession`, `useSession` and the guards see them as `Date`s rather than strings.

  ### Migrating
  1. Import the Better Auth instance from its new path, wherever the app mounts `auth.handler` or calls `auth.api` (usually `src/server/app.ts`):

     ```diff
     - import { auth } from "@fransek/start/auth/auth";
     + import { auth } from "@fransek/start/auth/instance";
     ```

     `createAuth` and `authFeatures` move to `@fransek/start/auth/create`:

     ```diff
     - import { authFeatures } from "@fransek/start/auth/auth";
     + import { authFeatures } from "@fransek/start/auth/create";
     ```

  2. Tests that fake the request context pass `session` instead of `user`, with the user inside it:

     ```diff
       fakeRequestContext({
     -   user: () => Promise.resolve(Result.ok(user)),
     +   session: () => Promise.resolve(Result.ok({ user, session })),
       });
     ```

     Code that mocks `userFromRequest` mocks `sessionFromRequest` instead, which answers `{ user, session }` or `null`. Code that called `context.user()` calls `getUser()`.

  3. Anything that reads `/api/session` itself, rather than through `getSession` or `useSession`, gets `{ user, dates }` (or `null`) instead of the user. Pass it to `reviveSession` from `@fransek/start/auth/dates`.

  No other step is needed: without `src/start.auth.ts` and `src/start.auth-client.ts`, the package builds the same instances as before. To add a plugin:

  1. Create `src/start.auth.ts` exporting `auth = createAuth({ plugins: [...] })` and `src/start.auth-client.ts` exporting `authClient = createAuthClient({ plugins: [...] })`.
  2. Add `auth: typeof import("./src/start.auth").auth` and `authClient: typeof import("./src/start.auth-client").authClient` to `Register` in `start.config.ts`.
  3. Add the plugin's tables and fields to `src/db/schema.ts`, then run `db:generate` and `db:migrate`.

- [#68](https://github.com/fransek/start/pull/68) [`68cd22a`](https://github.com/fransek/start/commit/68cd22ae15883b8d4471f9a5f6229c439bc200cc) Thanks [@fransek](https://github.com/fransek)! - **Breaking:** `@fransek/start/email/email` is now `@fransek/start/email/send`, named after what it exports (`sendEmail`, `canSendEmail`, `isEmailDelivered`, `EmailMessage`). The file paths that repeat their area and are browser-safe or in a server-only area (`error/error`, `config/config`, `seo/seo`, `db/db`, …) are unchanged, but the docs and examples now import them from the area (`@fransek/start/error`, `@fransek/start/config`), which already exports everything in them.

  ### Migrating
  1. Import the email helpers from their new path:

     ```diff
     - import { sendEmail } from "@fransek/start/email/email";
     + import { sendEmail } from "@fransek/start/email/send";
     ```

  2. Optionally, import `@fransek/start/<area>/<area>` paths (`error/error`, `config/config`, `seo/seo`, …) from `@fransek/start/<area>`. The old paths still work.

## 0.4.0

### Minor Changes

- [#55](https://github.com/fransek/start/pull/55) [`edd6c40`](https://github.com/fransek/start/commit/edd6c40e7e77aa985a542cb120b118ed710bc7cf) Thanks [@fransek](https://github.com/fransek)! - `ModuleProps` takes the module's loader as an optional second type argument and adds the `data` prop from it: `ModuleProps<"div", typeof client.getTodos>` in place of `ModuleProps<"div">` plus `data: LoaderData<typeof client.getTodos>`. Without it, `ModuleProps` is unchanged. The templates and the `start-module` skill use the new form.

- [#54](https://github.com/fransek/start/pull/54) [`2a13861`](https://github.com/fransek/start/commit/2a1386148ae4e054999586bf45881843f5c4aff3) Thanks [@fransek](https://github.com/fransek)! - Two new `AppError` types: `CONFLICT` (409, a duplicate or stale write; logged but not sent to analytics) and `UNAVAILABLE` (503, a dependency that is down). `runQuery` now returns a `CONFLICT` instead of a `DATABASE` error when a query breaks a unique constraint, and a 503 response with no error body is read as `UNAVAILABLE` rather than `NETWORK`. Both types have default messages in `englishTranslations`; apps that spell out their own `errors` translations can add `CONFLICT` and `UNAVAILABLE` entries, or let them fall back to `default`.

- [#56](https://github.com/fransek/start/pull/56) [`9731c7a`](https://github.com/fransek/start/commit/9731c7a926087f9a28f5918536ecdb4242387467) Thanks [@fransek](https://github.com/fransek)! - The response helpers in `@fransek/start/api/response` are one `response` object: `response.json(c, result)`, `response.text(...)` and `response.empty(...)` replace `jsonResponse`, `textResponse` and `emptyResponse`, which are no longer exported. The templates, docs and skills use the new form.

- [#59](https://github.com/fransek/start/pull/59) [`b2cbdf4`](https://github.com/fransek/start/commit/b2cbdf422dda2942fd857ee8fce4d3f86b482776) Thanks [@fransek](https://github.com/fransek)! - The RPC client and its companion are renamed. `client` from `@fransek/start/api` is now `api`, rooted at `/api`, so `client.api.todos.$get()` becomes `api.todos.$get()`; `ApiClient<T>` is its type. `invokeRPC` is now `resultOf`. The old names are no longer exported. The templates, docs and skills use the new names.

- [#61](https://github.com/fransek/start/pull/61) [`d1ece5e`](https://github.com/fransek/start/commit/d1ece5e22e28e4be7e3eb5280d07d12336f7a166) Thanks [@fransek](https://github.com/fransek)! - **Breaking:** the session lives in router context instead of the root route's loader data. `@fransek/start/auth` exports `createRootRoute` and `createRootRouteWithContext`, which take the router's own options and add `session` (the signed-in user or `null`) to every route's context. The root's own `beforeLoad` runs after the session is in and sees it. `useSession()` reads the session from there, and it and the guards throw when the root route came from `@tanstack/react-router` instead, rather than reading every visitor as signed out. In the browser a navigation no longer waits on `/api/session`: it uses the session it last knew (the one the server rendered with, at first) and refreshes it in the background once it is a minute old. Only after `useReloadSession` does a navigation wait for the server.

  Two route guards replace `requireSession`: `requireSignedIn(options, { signIn })` returns `{ session }` with the user or throws what `signIn` builds from the requested path, and `redirectSignedIn(options, { home })` throws what `home` builds for a signed-in visitor. `returnPath` is unchanged. The full template's root, account and sign-in routes use them.

  Migrating:

  - Root route: import `createRootRoute` (or `createRootRouteWithContext`) from `@fransek/start/auth` instead of `@tanstack/react-router`, and delete `loader: { handler: () => getSession(), staleReloadMode: "blocking" }` and `shouldReload: shouldReloadSession`. The root's other options, its `beforeLoad` included, stay as they are. A root loader that returned more than the session can keep its other fields as a plain `loader`.
  - `shouldReloadSession` is removed with nothing in its place; the root route asks for the new session during `useReloadSession`'s navigation.
  - `requireSession(location, (returnTo) => redirect(…))` becomes `requireSignedIn(options, { signIn: (returnTo) => redirect(…) })`, called with the whole `beforeLoad` options. The context key is `session` instead of whatever the route returned (the full template used `user`).
  - A sign-in page's `if (await getSession()) throw redirect(…)` in `beforeLoad` becomes `redirectSignedIn(options, { home: () => redirect(…) })`.
  - Code reading the session with `getRouteApi(rootRouteId).useLoaderData()` or from a route's `context` should use `useSession()` or `context.session`.

- [#63](https://github.com/fransek/start/pull/63) [`327d24c`](https://github.com/fransek/start/commit/327d24c1318432c1b391f1002005594fa55f4b7b) Thanks [@fransek](https://github.com/fransek)! - The package ships a stylesheet, so an app's `styles.css` writes `@import "@fransek/start";` instead of `@source "../node_modules/@fransek/start/dist";`. Its `@source` resolves against the package itself, so it holds wherever the package is installed, monorepos included. The templates use it; an existing app can swap the line.

  The templates also drop `@tailwindcss/typography`, which nothing in them used.

### Patch Changes

- [#64](https://github.com/fransek/start/pull/64) [`638a23a`](https://github.com/fransek/start/commit/638a23ad6498d576b9141462ec904c03da96f3b2) Thanks [@fransek](https://github.com/fransek)! - The error reference's copy and check icons come from `lucide-react` instead of inline SVG. `lucide-react` is now a peer dependency, which an app already has installed as a peer of `@fransek/ui`.

- [#57](https://github.com/fransek/start/pull/57) [`f5cbf95`](https://github.com/fransek/start/commit/f5cbf953a7d2c7aed29e8964befb87908ab2a5a0) Thanks [@fransek](https://github.com/fransek)! - `nonLocalizedPrefixes` in `defineConfig` adds to `/api` instead of replacing it, so an application that lists its own prefix (`["/webhooks"]`, say) no longer sends its API calls through the locale redirect. `/api` is always exempt and no longer needs listing; the templates and docs drop it.

## 0.3.0

### Minor Changes

- [#33](https://github.com/fransek/start/pull/33) [`29e57c1`](https://github.com/fransek/start/commit/29e57c1dde55c6b9b18078d974970df0f20fb6a3) Thanks [@fransek](https://github.com/fransek)! - Add `healthController` (`@fransek/start/db`), a `GET` endpoint answering 200 when the database answers `select 1` and 503 with an error id when it does not, and `limitBody` (`@fransek/start/security/body-limit`), Hono's body limit answering an oversized body with a `PAYLOAD_TOO_LARGE` error and leaving bodyless requests alone. The full template's API now serves `/api/health`, limits request bodies to 64 KB and answers CORS for `trustedOrigins` only.

- [#16](https://github.com/fransek/start/pull/16) [`479b5e0`](https://github.com/fransek/start/commit/479b5e01144ba64b2776e80fde3839211f9cc7a1) Thanks [@fransek](https://github.com/fransek)! - Create a claimable Neon database in development. When the dev server starts with `DATABASE_URL` unset and the app uses a database (a schema in `src/db/schema.ts`, or auth on), the `start()` plugin creates a database on [neon.new](https://neon.new), writes its URL to `.env.local` and logs the link to claim it within 72 hours. Turn it off with `start({ claimableDatabase: false })`; builds, test runs and CI never create one. The full template's README now starts from `pnpm dev`.

- [#32](https://github.com/fransek/start/pull/32) [`e5d7f87`](https://github.com/fransek/start/commit/e5d7f87b7b4d714aa8701f7c3e98ec06447cdab0) Thanks [@fransek](https://github.com/fransek)! - Replace the error id with a button that copies it. `DefaultErrorReference`, shown on the error card and in `toast.error`, no longer shows the id, which could not be selected inside a toast. It is now a "Copy error reference ID" button that copies the request id (or the error's own) to the clipboard and reads "Copied" for a moment once it has. If copying fails (no clipboard outside a secure context, or the write is refused), a dialog shows the id to select and copy by hand, and `toast.error` keeps its toast up while that dialog is open, through `ErrorReferenceProps`' new optional `onKeepOpenChange`. `ToastOptions` now derives from `ToastAddOptions` in `@fransek/ui/toast`, so it takes that package's own toast options too. **Breaking:** `LibTranslations["shell"]` drops `errorId` and `requestId` and gains `copyId` and `idCopied` (the button's label before and after copying) and `copyFailedTitle` and `copyFailedMessage` (the dialog's); an application that spells out its translations rather than spreading `englishTranslations` must update them.

- [#28](https://github.com/fransek/start/pull/28) [`16a59ec`](https://github.com/fransek/start/commit/16a59ec05e43049970b4382af949a510a5478227) Thanks [@fransek](https://github.com/fransek)! - Add a not-found page. `NotFound` (from `@fransek/start/module`) is the router's `defaultNotFoundComponent`, swappable as `NotFound` in `defineComponents`, with the package's own exported as `DefaultNotFound`; the server answers it with a 404. Both templates now set it, along with `defaultPreload: "intent"`, `defaultPendingMs: 300`, `defaultPendingMinMs: 400` and `defaultPreloadStaleTime: 0`. **Breaking:** `LibTranslations["shell"]` gains `notFoundTitle`, `notFoundMessage` and `notFoundHome`; an application that spells out its translations rather than spreading `englishTranslations` must add them.

- [#9](https://github.com/fransek/start/pull/9) [`ac5d957`](https://github.com/fransek/start/commit/ac5d9573672f7cd536b2eb4e7303e4bb267625cd) Thanks [@fransek](https://github.com/fransek)! - Make auth, the database, analytics and i18n optional.

  - Auth is turned on through the Vite plugin, `start({ auth: true })`, and is off by default. Analytics is on when `POSTHOG_KEY` or `VITE_POSTHOG_KEY` is set where the app is built, and `start({ analytics })` overrides that. A feature left off is replaced by a stand-in that imports nothing, so `better-auth`, `posthog-js`, `posthog-node` and `@posthog/react` need not be installed and never reach a bundle. Without auth every request is a signed-out visitor's; without analytics `AppError` is logged but not reported, and the content security policy leaves PostHog out. **Breaking:** an application that uses auth has to turn it on, and one that uses analytics needs its PostHog key set at build time.
  - `DATABASE_URL` is only required with auth on, or when `@fransek/start/db` is imported; `BETTER_AUTH_SECRET` only in production with auth on. `better-auth`, `drizzle-orm` and `@vercel/functions` are now optional peer dependencies.
  - In `defineConfig`, `locales` (default: `en` alone), `defaultLocale` (default: the first locale) and `nonLocalizedPrefixes` (default: `["/api"]`) are optional, and `name` may be one string for every locale.
  - `start.translations.ts` and `src/db/schema.ts` are optional: without them the package's own strings are English (exported as `englishTranslations` from `@fransek/start/app`), and the schema is empty.
  - `REQUEST_ID_HEADER` and `ERROR_ID_HEADER` moved to `@fransek/start/api/headers`; `analytics/middleware` still re-exports them.
  - `@fransek/create-start` scaffolds an app with none of these: no database, auth, analytics or locale routing, and no environment variables to set. Its README says how to add each one.

- [#29](https://github.com/fransek/start/pull/29) [`1e4a06b`](https://github.com/fransek/start/commit/1e4a06b5bde2ccfb3d600f92eab173df816f05b8) Thanks [@fransek](https://github.com/fransek)! - Protect a page with `requireSession` from `@fransek/start/auth`: in a route's `beforeLoad` it answers the signed-in user, or redirects a signed-out visitor to sign in with the page they asked for as the return path. `returnPath` reads that path back on the sign-in page and accepts only a path on this site, so it cannot be used as an open redirect. The full template uses both: its new account page (linked from the user's email in the header) sends a signed-out visitor through sign-in and back, and the sign-in page keeps the return path when switching to sign-up.

- [#25](https://github.com/fransek/start/pull/25) [`54439ab`](https://github.com/fransek/start/commit/54439ab953bbc7cbe89295485b36ec0d192ef89d) Thanks [@fransek](https://github.com/fransek)! - **Breaking:** remove `manifest` from `defineConfig`. Nothing in the package read it, so every app had to fill in colours that did nothing; delete it from `start.config.ts`. An app that serves its own `site.webmanifest` keeps its colours in that route.

- [#43](https://github.com/fransek/start/pull/43) [`8e8cec9`](https://github.com/fransek/start/commit/8e8cec9d170189faa76a7ff7cd28b34d101b00aa) Thanks [@fransek](https://github.com/fransek)! - Add `sitemapHandler({ paths })`, `robotsHandler({ disallow? })` and `manifestHandler({ icons, themeColor?, backgroundColor?, display? })` to `@fransek/start/seo`: `GET` handlers for an app's own `sitemap[.]xml`, `robots[.]txt` and `site[.]webmanifest` routes, so each route is a few lines. The manifest takes its name from the config. **Breaking:** `sitemapPaths` is removed from `defineConfig`; pass the paths to `sitemapHandler` instead.

  Both templates now serve `/robots.txt`, `/sitemap.xml` and `/site.webmanifest`, and ship placeholder favicons and app icons in `public/`, linked from the root route. The full template's end-to-end suite requests every page the sitemap lists and every icon the manifest names.

- [#24](https://github.com/fransek/start/pull/24) [`7e13b83`](https://github.com/fransek/start/commit/7e13b834555f0fb920154d6d43a1bf74bc42194f) Thanks [@fransek](https://github.com/fransek)! - Rename the application files the package reads from `app.*` to `start.*`, so it is clear they belong to `@fransek/start`: `app.config.ts` is now `start.config.ts`, `app.translations.ts` is `start.translations.ts`, and the components file is `src/start.components.tsx`. **Breaking:** the Vite plugin no longer reads `app.config.ts` or `app.translations.ts`; rename them, since an app with only the old names fails to find its config and falls back to the English translations. To upgrade, rename the files and any import of them (for example the `Register` augmentation's `import type config from "./app.config"`). Apps that pass the plugin's `config` or `translations` option are unaffected.

- [#13](https://github.com/fransek/start/pull/13) [`cd30338`](https://github.com/fransek/start/commit/cd303389aa14992b44c61d9b888124c61fb4308e) Thanks [@fransek](https://github.com/fransek)! - Make the package's own React components replaceable. An application's `src/start.components.tsx` (or the file the plugin's `components` option names) default-exports `defineComponents({ ... })` from `@fransek/start/app/components`, and each component given is rendered wherever the package rendered its own: `Loading` (module and `Suspense` fallback), `AppErrorComponent` (the error card the boundaries and the router's error component show), `ErrorReference` (the id on that card and in `toast.error`) and `LinkEmail` (the auth emails' layout). The package's own are exported as `DefaultLoading`, `DefaultAppErrorComponent`, `DefaultErrorReference` and `DefaultLinkEmail`, for a replacement to wrap. **Breaking:** `Loading` takes `LoadingProps` (`className`, `data-testid`) rather than every `Spinner` prop.

- [#34](https://github.com/fransek/start/pull/34) [`ae1c67e`](https://github.com/fransek/start/commit/ae1c67efe03993f43d1a82cc323e0006e73e4bc6) Thanks [@fransek](https://github.com/fransek)! - Deploy to Vercel. `fransek-start check-env`, the package's new command line, validates the server environment under production rules against the features the app's Vite config turns on, so a bad variable fails a deploy instead of every request; the `start()` plugin exposes those features as `api.features()`. Both templates now build through Nitro (Vercel output on Vercel) and ship a `vercel.json` that runs `pnpm env:check` first; the full template then migrates, over `DATABASE_URL_UNPOOLED` when Neon's Vercel integration sets it, and its README covers deploying with Neon.

### Patch Changes

- [#26](https://github.com/fransek/start/pull/26) [`dfa93ef`](https://github.com/fransek/start/commit/dfa93ef1f6712c4bf9ea0c792a19259e0f0dde18) Thanks [@fransek](https://github.com/fransek)! - Sign-up and sign-in work on a dev server on any localhost port. With `BETTER_AUTH_URL` unset in development, Better Auth's base URL now follows the request to whichever `localhost` or `127.0.0.1` port it came in on, instead of `http://localhost:3000`, which made `vite dev --port 3302` fail with `INVALID_ORIGIN`. Production, previews and any app with `BETTER_AUTH_URL` set are unchanged.

- [#17](https://github.com/fransek/start/pull/17) [`bbb9550`](https://github.com/fransek/start/commit/bbb9550ce351eadc96c963419f27893703438218) Thanks [@fransek](https://github.com/fransek)! - Fix the dev server's browser errors in an app installed from npm: the plugin now has Vite pre-bundle the dependencies the package's browser code imports (`@fransek/ui` and, when on, Better Auth's and PostHog's clients), so `use-sync-external-store/shim` no longer fails to load. The auth emails are server-only and left out of the `@fransek/start/auth` barrel, which kept `react-email` out of the browser; import them from `@fransek/start/auth/emails`.

- [#19](https://github.com/fransek/start/pull/19) [`6459232`](https://github.com/fransek/start/commit/6459232906db1de95bd5c2e20fc8aa017bf47c16) Thanks [@fransek](https://github.com/fransek)! - Fix `AppType` referencing itself once a mounted module's repository uses `db`. `Register` lookups now read only the key they need, so `dbSchema` no longer pulls in `appType`; before, `tsc` reported TS2502 in `start.config.ts` and every RPC call came back `unknown`.

- [#49](https://github.com/fransek/start/pull/49) [`d0b8ca5`](https://github.com/fransek/start/commit/d0b8ca5a645fcd703fcdadda9c310755da09eaab) Thanks [@fransek](https://github.com/fransek)! - Sign out without the next page flashing the old session. `useReloadSession` now has the root route reload the session during its navigation, for an app whose root route sets `shouldReload: shouldReloadSession` (new in `@fransek/start/auth`), so leaving the account page no longer renders home as signed in first. The full template's root route sets it, and its home page shows the signed-out hero without waiting for the todos.

## 0.2.0

### Minor Changes

- [#6](https://github.com/fransek/start/pull/6) [`a6aecea`](https://github.com/fransek/start/commit/a6aecea7198f48f3a8e51d53e891d01b476e7175) Thanks [@fransek](https://github.com/fransek)! - Add a barrel per area (`@fransek/start/error`, `@fransek/start/module`, …) alongside the per-file entry points. A barrel leaves out its area's server-only files, which the dev server would otherwise load in the browser; import those by path.

## 0.1.0

### Minor Changes

- [#3](https://github.com/fransek/start/pull/3) [`e2437e5`](https://github.com/fransek/start/commit/e2437e5b2dcbcb1e1885e033dcba794e1092cf26) Thanks [@fransek](https://github.com/fransek)! - First release: the `src/lib` of the fransek/start-template repo as one tree-shakable package, with a Vite plugin (`@fransek/start/vite/plugin`) and a `Register` interface (`@fransek/start/app/register`) that connect it to an application's config, translations, Drizzle schema and API type.
