# Request

`@fransek/start/request`

Everything the server knows about the request being handled lives on one
request context, built before TanStack Start sees the request. Every
request-scoped read in the package (the locale, the signed-in user, the
origin, the analytics id, the request id) goes through it, so each is worked
out once per request, and only if something asks.

## Setup

`createStartEntry({ app })` in `src/server.ts` builds the context and hands it
to TanStack Start; see [Server entry](server.md).

## The context

`createRequestContext(request, { fetchApi })` (server-only, from
`@fransek/start/request/create`) returns a `RequestContext`:

| Field             | What it is                                                     | Read it through                                                  |
| ----------------- | -------------------------------------------------------------- | ---------------------------------------------------------------- |
| `requestId`       | A fresh UUID for this request                                  | `getRequestId` ([API](api.md))                                   |
| `vercelId`        | Vercel's `x-vercel-id`, which its runtime logs are searched by | the [log](log.md) entries                                        |
| `fetchApi`        | The API in this process                                        | the RPC [`api`](api.md)                                          |
| `memo`            | Promises shared within this request                            | `memoize` ([Caching](cache.md))                                  |
| `nonce`           | This response's CSP nonce                                      | `getNonce` ([Security](security.md))                             |
| `locale()`        | The locale the request asks for                                | `getLocale` ([i18n](i18n.md))                                    |
| `origin()`        | The origin the browser requested                               | `getOrigin` ([SEO](seo.md))                                      |
| `clientAddress()` | The visitor's address, or `undefined` when none can be trusted | `getClientAddress` ([Security](security.md#the-clients-address)) |
| `distinctId()`    | The visitor's PostHog id, or `undefined`                       | `getDistinctId` ([Analytics](analytics.md))                      |
| `session()`       | The signed-in user and session, or `null`, as a `Result`       | `getUser` / `requireUser` / `getAuthSession` ([Auth](auth.md))   |
| `freshSession()`  | The same, read past the cookie cache                           | the same three, with `{ fresh: true }`                           |

The derived values are functions rather than getters, because TanStack copies
the context with `Object.keys` and would run every getter up front. Each one is
computed on its first call and kept for the rest of the request, so a request
that never asks for the session never queries for it. The API's in-process
calls during server rendering run inside the page's context, and see the
page's values.

Read the values through the accessors in the right-hand column, not from the
context directly. Where something new needs the raw context,
`getRequestContext()` (from `@fransek/start/request`) returns it, or
`undefined` where there is none: in the browser, a unit test, a script, or a
request middleware (which is handed the context as an argument instead).

## Testing

`fakeRequestContext(overrides?)` (from `@fransek/start/request/testing`)
builds a context with fixed values (a signed-out, anonymous visitor in the
default locale) for tests that mock `getRequestContext`:

```ts
import * as context from "@fransek/start/request/context";
import { fakeRequestContext } from "@fransek/start/request/testing";
import { Result } from "evercatch";

vi.spyOn(context, "getRequestContext").mockReturnValue(
  fakeRequestContext({
    session: () => Promise.resolve(Result.ok({ user, session })),
  }),
);
```

A `session` override answers `{ fresh: true }` reads too, unless
`freshSession` is overridden as well.
