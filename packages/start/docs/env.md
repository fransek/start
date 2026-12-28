# Environment

`@fransek/start/env`

The environment variables the package reads, and [the application's
own](#your-own-variables), parsed with Zod when first imported. A bad environment fails with one error that lists every missing or
malformed variable, rather than the first one hit at runtime.

## Variables

Every variable is optional unless a feature that needs it is on. A blank
variable counts as unset, because copying an `.env.example` leaves every
variable present and empty.

| Variable                                                                         | Needed for                         | Notes                                                                                   |
| -------------------------------------------------------------------------------- | ---------------------------------- | --------------------------------------------------------------------------------------- |
| `DATABASE_URL`                                                                   | [Database](db.md), [auth](auth.md) | Checked at boot with auth on; otherwise when `db` is first imported.                    |
| `BETTER_AUTH_SECRET`                                                             | [Auth](auth.md) in production      | At least 32 characters. Outside production Better Auth falls back to a built-in secret. |
| `BETTER_AUTH_URL`                                                                | [Auth](auth.md)                    | The app's origin, where it is not on Vercel. See [Security](security.md#origins).       |
| `POSTHOG_KEY`, `POSTHOG_HOST`                                                    | [Analytics](analytics.md)          | The server's PostHog project key and host.                                              |
| `VITE_POSTHOG_KEY`, `VITE_POSTHOG_HOST`                                          | [Analytics](analytics.md)          | The browser's, inlined at build. Use the same project as `POSTHOG_KEY`.                 |
| `RESEND_API_KEY`, `EMAIL_FROM`                                                   | [Email](email.md)                  | Both or neither. `EMAIL_FROM` is a sender on a domain verified with Resend.             |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`                             | [Redis](redis.md)                  | Both or neither.                                                                        |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN`                                           | [Redis](redis.md)                  | The names the Vercel Marketplace sets; folded into the `UPSTASH_*` pair.                |
| `VERCEL_ENV`, `VERCEL_URL`, `VERCEL_BRANCH_URL`, `VERCEL_PROJECT_PRODUCTION_URL` | [Security](security.md#origins)    | Set by Vercel. `VERCEL_ENV` also decides [`deploymentEnv`](#deploymentenv).             |
| `NODE_ENV`                                                                       |                                    | `production` makes the auth secret required and turns off console email.                |

A pair given by half fails at boot, rather than on the first email or Redis
call.

## `serverEnv`

Server-only, from `@fransek/start/env/server`:

```ts
import { serverEnv } from "@fransek/start/env/server";

if (serverEnv.RESEND_API_KEY) { ... }
```

`serverEnv` is validated against the features the application turned on
(`enabledFeatures`, see [App and config](app.md#enabled-features)) and against
`NODE_ENV`. In client code `process.env` is empty, so never import it there.

`parseServerEnv(source, features?, schema?)` parses another source the same way, for
tests:

```ts
import { parseServerEnv } from "@fransek/start/env/server";

parseServerEnv({ ...process.env, NODE_ENV: "production" }, { auth: true });
```

## Checking before a deploy

```bash
fransek-start check-env
```

The package's command line validates the environment it runs in the way the
built app will when it starts: under production rules, against the features
the app's Vite config turns on and [the app's own
variables](#your-own-variables), the server's and the browser's. It resolves
`vite.config.ts` for those, so run it from the app's root, with the `start()`
plugin in its config. It exits non-zero with every problem listed, so a deploy that runs it
first fails on a missing or malformed variable instead of serving every
request an error. The templates run it as `pnpm env:check`, first in the
build command in `vercel.json`.

A Vercel preview runs with `NODE_ENV=production` too, so a variable scoped to
Production only fails a preview's check. Without `DATABASE_URL` on a preview,
the usual cause is Neon's Vercel integration not creating a database branch
for it, and the message says so.

## `clientEnv`

From `@fransek/start/env/client`, safe on both sides: the `VITE_` variables Vite
inlines into the client build, validated. A value is fixed when the app is
built, so changing one means rebuilding.

## `deploymentEnv`

From `@fransek/start/env`, safe on both sides: where the app runs, as
`"development"`, `"preview"` or `"production"`. For what production should not
show, such as dev tools:

```ts
import { deploymentEnv } from "@fransek/start/env";

if (deploymentEnv !== "production") { ... }
```

| Value         | When                                                            |
| ------------- | --------------------------------------------------------------- |
| `development` | The dev server (`vite dev`), and Vitest with the plugin         |
| `preview`     | A build with `VERCEL_ENV=preview`, custom environments included |
| `production`  | Any other build, one run locally included                       |

`NODE_ENV` cannot tell a preview from production: it is `production` in both.

The Vite plugin fixes the value when the app is built, so the server and the
browser always agree, and a bundle leaves out code that a comparison rules
out. A few things follow:

- `VERCEL_ENV` is read from the build's own environment, not from `.env`
  files, where `vercel env pull` writes it. On Vercel it needs "Enable access
  to System Environment Variables" in the project's settings; without it a
  preview counts as production.
- A module behind a dynamic `import()` still gets a chunk in the build, though
  nothing loads it. To leave that out too, compare the value Vite replaces in
  the source, which `deploymentEnv` holds:

  ```ts
  const DevTools =
    import.meta.env.DEPLOYMENT_ENV !== "production"
      ? lazy(() => import("./dev-tools"))
      : null;
  ```

- Hiding a control does not protect what it calls. Check `deploymentEnv` on
  the server as well.

## Your own variables

An application declares its own variables in two files, each exporting a Zod
object. Both are optional.

```ts
// src/start.env.ts (server-only)
import z from "zod";

export const serverEnvSchema = z.object({
  STRIPE_SECRET_KEY: z.string(),
  SLACK_WEBHOOK_URL: z.url().optional(),
});
```

```ts
// src/start.env-client.ts (loaded by the browser)
import z from "zod";

export const clientEnvSchema = z.object({
  VITE_CONTACT_EMAIL: z.email(),
});
```

Register them, beside the rest of [`Register`](app.md#register), so their
values are typed:

```ts
declare module "@fransek/start/app/register" {
  interface Register {
    serverEnv: typeof import("./src/start.env").serverEnvSchema;
    clientEnv: typeof import("./src/start.env-client").clientEnvSchema;
  }
}
```

Then read them where the package's own are read:

```ts
import { clientEnv } from "@fransek/start/env";
import { serverEnv } from "@fransek/start/env/server";

serverEnv.STRIPE_SECRET_KEY; // string
clientEnv.VITE_CONTACT_EMAIL; // string
```

They are validated together with the package's, so one error lists every
problem, and `fransek-start check-env` checks both files before a deploy.

- Two files, because the browser loads the client one: a server variable
  declared there would put its name in the bundle. Vite exposes only `VITE_`
  variables to the browser, so any other name in it is always missing.
- A blank variable counts as unset, so plain Zod is enough: `z.string()`
  refuses a blank value, and `.optional()` accepts one.
- A variable required only in production can say so:
  `process.env.NODE_ENV === "production" ? z.string() : z.string().optional()`
  in the server file, and `import.meta.env.PROD` in the client one.
- Declaring one of the package's variables again can make it required, but
  not change its value or type: the package reads it too.
- `check-env` loads the files outside the app's Vite plugins. Keep them to
  Zod and plain modules, and import nothing from `@fransek/start/env`, which
  reads them.
- Commit both files: they hold no values. A `.gitignore` pattern such as
  `*.env*` matches them too, and a deploy without them checks nothing of the
  app's. The templates' `.gitignore` leaves them alone.
- The `envServer` and `envClient` options of the
  [Vite plugin](app.md#the-vite-plugin) name other paths.

`parseEnv(schema, source)` and `optional(schema)` (from `@fransek/start/env`)
parse any other source, such as a script's: `parseEnv` throws one error
listing every problem, and `optional` treats a blank value as unset.
