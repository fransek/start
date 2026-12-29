# Server entry

`@fransek/start/server`

The TanStack Start server entry, which every request enters through and every
response leaves by. Server-only.

## Setup

Export it from `src/server.ts`, with the app's Hono API:

```ts
// src/server.ts
import { createStartEntry } from "@fransek/start/server";
import { app } from "./server/app";

export default createStartEntry({ app });
```

For each request it:

- builds the [request context](request.md), which the locale, the session, the
  origin and the request id are read through;
- serves the RPC client's calls during server rendering from `app`, in the
  same process (see [API](api.md#in-process-calls));
- with analytics on, passes the browser's PostHog requests on to PostHog (see
  [Analytics](analytics.md#adblockers));
- adds the [security headers](security.md) to the response, with a content
  security policy naming that request's nonce.

## Changing the response

`onResponse(response, { request, context })` runs on every response, pages and
API alike, and what it returns is what is sent:

```ts
export default createStartEntry({
  app,
  onResponse(response, { context }) {
    response.headers.set("X-Request-Id", context.requestId);
    return response;
  },
});
```

It runs after the security headers are set, so it can change those as well.
Return the response it was given, whose headers are mutable, or a copy that
keeps them: a new `Response` without them is sent without them.

## Writing the entry yourself

An app that needs more than that can use the parts on their own:

```ts
import { proxyAnalytics } from "@fransek/start/analytics/proxy";
import { createInProcessFetch } from "@fransek/start/api/in-process";
import { createRequestContext } from "@fransek/start/request/create";
import { withSecurityHeaders } from "@fransek/start/security/headers";
import { getRequest } from "@tanstack/react-start/server";
import handler, { createServerEntry } from "@tanstack/react-start/server-entry";
import { app } from "./server/app";

const fetchApi = createInProcessFetch(app.fetch, getRequest);

export default createServerEntry({
  async fetch(request) {
    const context = createRequestContext(request, { fetchApi });
    const response = await (proxyAnalytics(request) ??
      handler.fetch(request, { context }));
    return withSecurityHeaders(response, context.nonce);
  },
});
```
