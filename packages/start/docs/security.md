# Security

`@fransek/start/security`

Security headers on every response, a nonce-based content security policy on
every document, the origins the app trusts, and limits on request bodies and
on how often a client can call the API.

## Setup

`createStartEntry` in `src/server.ts` adds the headers to every response (see
[Server entry](server.md)). Give the router the nonce it puts in the policy:

```ts
// src/router.tsx
import { getNonce } from "@fransek/start/security/document-nonce";

createRouter({ routeTree, ssr: { nonce: getNonce() } });
```

## What is sent

`withSecurityHeaders(response, nonce)` (server-only, from
`@fransek/start/security/headers`) returns a copy of the response with:

- on every response: `Strict-Transport-Security`, `X-Content-Type-Options:
nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy:
strict-origin-when-cross-origin`, a `Permissions-Policy` denying the camera,
  microphone and location, and `Cross-Origin-Opener-Policy: same-origin`;
- on an HTML document: `Cache-Control: private, no-cache` unless the route set
  its own, since every page embeds the signed-in user and a one-off nonce;
- on an HTML document, outside `vite dev`: the content security policy.

The policy runs only scripts carrying the response's nonce, or loaded by one
that does (`'strict-dynamic'`). It allows PostHog only with
[analytics](analytics.md) on, styles and fonts from the app itself, images from
any HTTPS source, and no framing. On a Vercel preview it lists the toolbar's
hosts instead of using `'strict-dynamic'`, since the toolbar is injected
without the nonce. `contentSecurityPolicy(nonce, preview?)` returns the policy
string on its own.

### Fonts

Bundle fonts with the app, for example with [Fontsource](https://fontsource.org),
as the templates do in `src/styles.css`. The policy blocks a font service such as
Google Fonts, which would also be sent every visitor's IP address. To allow one
anyway, add its hosts in [`onResponse`](server.md#changing-the-response):

```ts
export default createStartEntry({
  app,
  onResponse(response) {
    const policy = response.headers.get("Content-Security-Policy");
    if (policy) {
      response.headers.set(
        "Content-Security-Policy",
        policy
          .replace("style-src", "style-src https://fonts.googleapis.com")
          .replace("font-src", "font-src https://fonts.gstatic.com"),
      );
    }
    return response;
  },
});
```

### Under the dev server

The policy is left out under `vite dev`, whose client injects inline scripts
no nonce reaches. Test it against a production build.

## The nonce

- `createNonce()`: a fresh nonce, which `createRequestContext` calls once per
  request.
- `getNonce()`: the current document's nonce, on both sides. On the server it
  is the request context's; in the browser it is read back from the router's
  `csp-nonce` meta tag.

A script you render yourself needs the nonce. TanStack's `ScriptOnce` and
anything the router emits get it from `ssr.nonce`.

## Origins

From `@fransek/start/security/origins`, server-only:

- `baseURL`: the origin the app serves itself from. The production domain on a
  Vercel production deployment, otherwise `BETTER_AUTH_URL`, the deployment's
  own URL, or `http://localhost:3000`. So a preview authenticates against
  itself, not production.
- `authBaseURL`: what Better Auth gets as its base URL. On a dev server
  without `BETTER_AUTH_URL` it follows the request to any `localhost` or
  `127.0.0.1` port, so `vite dev --port 3302` signs in without setting the
  variable; everywhere else it is `baseURL`.
- `trustedOrigins`: every origin the app may be reached on, which
  [Better Auth](auth.md) checks requests against. Give it to Hono's `cors`
  too, `cors({ origin: trustedOrigins, credentials: true })`, so a
  cross-origin preflight gets a refusal and there is one place to widen it for
  a client hosted elsewhere.

Off Vercel, set `BETTER_AUTH_URL` to the app's public origin.

## Request bodies

`limitBody({ maxSize? })`, from `@fransek/start/security/body-limit`
(server-only), is Hono middleware that answers a body over `maxSize` bytes
(default 64 KB) with a `PAYLOAD_TOO_LARGE` [error](error.md) and status 413.
Mount it before Better Auth's handler, so its endpoints are covered too:

```ts
import { limitBody } from "@fransek/start/security/body-limit";

app
  .use(limitBody())
  .on(["GET", "POST"], "/auth/*", (c) => auth.handler(c.req.raw));
```

Use it rather than Hono's `bodyLimit`, which turns a request without a body,
such as a `DELETE`, into a 500 on the Node server: `limitBody` skips requests
that declare no body (no `content-length` or `transfer-encoding`), and
HTTP/1.1 has no other way to send one.

## Rate limiting

`rateLimit({ name, limit, window, key? })`, from
`@fransek/start/security/rate-limit` (server-only), is Hono middleware that
answers a client over `limit` calls in `window` seconds with a `RATE_LIMITED`
[error](error.md), status 429 and a `Retry-After` header. Mount it for the
whole API or for one route:

```ts
import { rateLimit } from "@fransek/start/security/rate-limit";

app
  .on(["GET", "POST"], "/auth/*", (c) => auth.handler(c.req.raw))
  .use(rateLimit({ name: "api", limit: 300, window: 60 }))
  .route("/todos", todosController);
```

Mounted after Better Auth's handler, it leaves out the endpoints Better Auth
[limits itself](auth.md). Calls the server makes to its own API while rendering
a page are not counted.

- **`name`** keeps limiters apart. Two with the same name share their counts.
- **`key`** is what to count by, instead of the client's address. Where it
  returns `undefined`, the address is used, so this counts by user and by
  address for visitors who are signed out:

  ```ts
  rateLimit({
    name: "export",
    limit: 5,
    window: 3600,
    key: async () => {
      const [, user] = await getUser();
      return user?.id;
    },
  });
  ```

It needs `@upstash/redis` installed, and counts in [Redis](redis.md) when that
is configured. **Without Redis it counts in memory, so on Vercel each warm
instance has its own count and the limit is only approximate.** When Redis fails
or takes more than a second, calls are allowed, and Redis is left alone for ten
seconds before it is tried again.

Windows are fixed, starting at a client's first call, so around the end of one a
client can get up to twice the limit.

### Counting in a service

`createRateLimiter({ name, limit, window })`, from the same file, is the counter
on its own, for a service or for work that can fail. Create it once, at module
level:

```ts
import { getClientAddress } from "@fransek/start/security/client-address";
import { createRateLimiter } from "@fransek/start/security/rate-limit";

const contactLimit = createRateLimiter({
  name: "contact",
  limit: 3,
  window: 60 * 60,
});

const key = getClientAddress() ?? "unknown";
const { allowed, retryAfter } = await contactLimit.take(key);
if (!allowed) {
  return Result.err(
    new AppError("Too many messages", AppError.Type.RATE_LIMITED),
  );
}

const [error] = await sendEmail(message);
if (error) await contactLimit.release(key);
```

`release` gives back a slot that `take` allowed. A refused call takes no slot, so
don't release one.

### The client's address

`getClientAddress()`, from `@fransek/start/security/client-address`
(server-only), is the visitor's address, or `undefined` where none can be
trusted. It reads `x-forwarded-for` only when that holds a single address, which
is Better Auth's rule too, and cuts an IPv6 address to its /64.

Vercel overwrites the header, so a client cannot spoof it there. **On another
host, make sure the proxy in front of the app overwrites it as well.** One that
passes the client's own header on lets anyone around the limit. With one that
appends to it, or with no proxy at all, there is no address to trust and every
client shares one count: pass a `key` that reads what your host sets.
