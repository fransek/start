# Analytics

`@fransek/start/analytics`

[PostHog](https://posthog.com), wired into the rest of the package: every
`AppError` of a captured type reports itself, every API request is recorded as
an event, and a signed-in user is identified.

## Turning it on

1. Install `posthog-js`, `posthog-node`, `@posthog/react` and
   `@vercel/functions`.
2. Set the project key where the app is built (the shell or a `.env` file):
   `VITE_POSTHOG_KEY` for the browser and `POSTHOG_KEY` for the server, both
   the same project's key. `VITE_POSTHOG_HOST` and `POSTHOG_HOST` set the host;
   the browser defaults to `https://us.i.posthog.com`.

   Analytics is on when either key is set at build, since leaving PostHog out
   of the bundle can only happen then. `start({ analytics })` overrides that
   either way.

3. Wrap the document in `PostHogProvider`:

   ```tsx
   // src/routes/__root.tsx
   import { PostHogProvider } from "@fransek/start/analytics";

   <body>
     <PostHogProvider>
       <main>{children}</main>
     </PostHogProvider>
     <Scripts />
   </body>;
   ```

4. Add `analyticsMiddleware` to the API, before the routes:

   ```ts
   // src/server/app.ts
   import { analyticsMiddleware } from "@fransek/start/analytics/middleware";

   const routes = app
     .onError(errorHandler)
     .notFound(notFoundHandler)
     .use(analyticsMiddleware)
     .route("/todos", todosController);
   ```

With analytics off, `AppError` is logged but not reported, nothing PostHog
reaches the bundle, and the [content security policy](security.md) leaves
PostHog out.

## When PostHog loads

`posthog-js` is large, so it is left out of the bundle every page loads.
`PostHogProvider` fetches it once the page has hydrated. What happens before
then is held and passed on in order: `identifyUser`, `resetIdentity`,
`setAnalyticsConsent`, captured errors, and calls on the client `usePostHog`
returns. Reading from that client, such as `get_distinct_id()`, gives
`undefined` until PostHog has loaded, and clicks made before then are not
autocaptured. Without a key PostHog is never fetched.

Import the hooks from the slim entry, because the main entry of
`@posthog/react` imports `posthog-js` and puts it back in the bundle:

```tsx
import { usePostHog } from "@posthog/react/slim";

const posthog = usePostHog();
posthog.capture("puzzle_rated", { rating: "up" });
```

For the same reason, import only types from `posthog-js` itself.

## What is recorded

- **Page views.** The page a visit starts on, sent once PostHog has loaded, and
  every client-side navigation to another path. A change to only the query or
  the hash is not one. With `requireConsent`, the first is sent when the
  visitor answers. Leaving a page is recorded too.
- **Errors.** `AppError` calls `captureAppError` from its constructor for the
  [captured types](error.md#types), with its type, severity, description,
  context, validation errors, id and request id as properties. On the server
  it is sent immediately, kept alive with `waitUntil`.
- **API requests.** `analyticsMiddleware` records an `api_request` event per
  request: route, path, masked URL, method, status, duration, and the
  `errorId` and `requestId` that tie it to a failure. It sets the
  `x-request-id` header. In-process calls during server rendering are skipped,
  and Better Auth paths are recorded by route pattern only, since they carry
  live tokens. To leave a route out, see [below](#leaving-out-a-route).
- **Identity.** With auth on, `PostHogProvider` identifies a signed-in user
  once PostHog loads, [`useReloadSession`](auth.md#in-components) identifies
  one who has just signed in, and `signOut` resets the identity. Server events
  use the visitor's distinct id from the PostHog cookie.

Personal data in URLs is masked, along with any `token` parameter.

## Leaving out a route

`createAnalyticsMiddleware({ skip })` is `analyticsMiddleware` with a function
that decides which requests are not recorded:

```ts
import { createAnalyticsMiddleware } from "@fransek/start/analytics/middleware";

app.use(
  createAnalyticsMiddleware({ skip: (c) => c.req.path === "/api/votes" }),
);
```

Use it for a route that sends an [anonymous event](#anonymous-events) of its
own, since the `api_request` carries the visitor's distinct id a moment apart
and could tie the two together. A route mounted before the middleware is not
recorded either, but then also misses what is mounted after it, such as CORS,
CSRF and the body limit. A failure on a skipped route still reports itself as an `AppError`.

## Anonymous events

`captureAnonymousEvent(event, properties?)` sends a server event that cannot be
tied to a person, such as a vote or a guess:

```ts
import { captureAnonymousEvent } from "@fransek/start/analytics/anonymous";

void captureAnonymousEvent("vote_cast", { option: "a" });
```

Each event gets a random distinct id of its own, no person profile and no
location, so two events from one visitor cannot be tied together either. Three
things are left to the app:

- **Skip the route's `api_request`**, [as above](#leaving-out-a-route).
  Otherwise the visitor's own event is recorded a moment apart, and the two can
  be matched by time.
- **Keep the properties anonymous.** They are sent as they are, so leave out
  user ids, request ids and anything a visitor typed.
- **Do not send an identified event for the same action**, from the browser
  either, for the same reason as the first.

The event is kept alive with `waitUntil`, so there is no need to await it.
Awaiting gives a `Result` that says whether PostHog took the event, but holds
the response while the SDK retries. A failure is logged and not reported to
PostHog. Without a PostHog key nothing is sent, and the result is ok.

## API

From `@fransek/start/analytics`:

- `PostHogProvider`: loads and initializes `posthog-js` in the browser, and
  provides it to `@posthog/react`'s hooks. See
  [When PostHog loads](#when-posthog-loads).
- `captureAppError(error)`: what `AppError` calls. Rarely needed directly.
- `identifyUser(id, properties?)` and `resetIdentity()`: browser-only; no-ops
  on the server.
- `getDistinctId()`: the current request's PostHog distinct id, or
  `undefined`.
- `maskUrl(url)`: a URL with every query value masked and no credentials or
  fragment, as analytics may record it.

Server-only, imported by path:

- `captureAnonymousEvent(event, properties?)`
  (`@fransek/start/analytics/anonymous`): sends an event that cannot be tied to
  a person, and returns a `Result`.
- `analyticsMiddleware` and `createAnalyticsMiddleware({ skip? })`
  (`@fransek/start/analytics/middleware`).
- `phServerClient` (`@fransek/start/analytics/client`): the `posthog-node`
  client, for server events of your own.
- `distinctIdFromRequest(request)` (`@fransek/start/analytics/cookie`): what
  the request context's `distinctId` is derived from.
- `POSTHOG_KEY` and `POSTHOG_HOST` (`@fransek/start/analytics/config`): the
  server's key and host, falling back to the `VITE_` ones.
