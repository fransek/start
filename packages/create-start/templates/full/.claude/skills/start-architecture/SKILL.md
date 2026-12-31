---
name: start-architecture
description: >-
  The architecture of an @fransek/start app: features as vertical slices,
  the modules they give a page, what each layer (view, content, state, API
  client, loader, controller, service, repository, gateway) is responsible
  for, the page and API server around them, and which parts of src may
  import which. Read before deciding where new code belongs, moving feature
  code, or reviewing whether code is in the right place.
---

# Architecture

How the app is structured, what each layer is responsible for, and which
rules hold across all of them. The foundations the layers are built on (the
error model, the API seam, i18n, the module shell, the database client) come
from `@fransek/start`; `start-app` covers using them, and `start-module` walks
through building a feature layer by layer.

## Overview

The app is composed of **features**: self-contained vertical slices of
functionality, each a directory that owns everything about one subject from its
database queries up to its rendered UI. What a feature renders is one or more
**modules**: components wrapped with `createModule`, which load and fail on
their own. A page is an arrangement of modules, and the API server is an
aggregation of the API slices features expose. Neither owns feature logic
itself.

These features are the app's own. The optional features of the package, such as
the database and auth, are something else (`start-features`).

Three properties follow from that, and are what the rest of this document
protects:

**A module is safe to drop anywhere.** It brings its own data, its own
strings, its own error and loading states. Placing one on a page is a matter
of rendering it and handing it its data, never of the page knowing how the
feature works.

**A feature is changed in one directory.** Its layers sit next to each other
rather than in per-layer top-level folders, so the code that changes together
lives together, and deleting a feature means deleting a directory.

**Failures are values with a known shape.** Every layer returns a `Result`
rather than throwing across a boundary, so a failure keeps its meaning as it
travels from a database driver to a rendered message.

## How a request reaches a feature

Two paths lead into a feature's server side, and both go through the API:

- **Initial data** runs page → loader → API server → controller → service.
  The loader wraps one of the feature's API client functions, and the page starts
  it itself, so data is on its way before the module renders.
- **Interaction** runs view → state → API client → API server → controller →
  service. Everything the user does after the first render takes this path.

Both reach the service, the one layer that may be skipped (see
[Service](#service)). Below it, the repository talks to the database and the
gateway to anything outside the app. The view also reads content, the
feature's localized strings, which calls nothing.

## Top-level elements

`src` is divided into a handful of elements, each with a single job:

- **`src/features`**: the features and their modules, the subject of most of
  this document.
- **`src/routes`**: the page and API route tree. Pages live here.
- **`src/server`**: the API server, which mounts every feature's controller.
- **`src/shared`**: what features share without owning it: event contracts,
  types two features speak in, helpers several of them use the same way, a
  store for state no single feature owns. It does not exist until a second
  feature needs something: a helper with one caller belongs in that feature.
- **`src/components`**: presentational components used by more than one
  feature, also created when first needed.
- **`src/db`**: the table declaration, `schema.ts` (or `schema/index.ts`),
  once the app has a database.
- The files directly in `src` (`server.ts`, `start.ts`, `router.tsx`) are the
  entry points TanStack Start looks for.

What every app built on the package needs (errors, the API client, i18n, the
module shell, auth, the database client) is imported from `@fransek/start`,
not kept in `src`. Beside `src`, `start.config.ts` holds what makes the app
this app (its name, locales and theme), `start.translations.ts` the strings
the package shows a user, and `src/start.components.tsx`, when it exists, the
package components the app swaps for its own.

## Dependency rules

A layer may depend only on the layers below it in its own feature, plus the
package, `src/shared`, `src/components` and `src/db`. Between elements the
directions are enforced rather than merely documented:
`eslint-plugin-boundaries` in `eslint.config.js` denies every dependency it
does not list, so a violation fails `pnpm lint`. That config is the
authoritative list, with the reason for each allowance beside it. An app
whose `eslint.config.js` predates it has no such check, and the rules hold
all the same. The rules
that shape the architecture:

- **A feature never imports another feature.** Two features that need the same
  thing share it through `src/shared` or `src/components`, and read the same
  tables through `src/db`. That is what keeps a feature deletable and its
  modules droppable.

  Calling another feature's endpoint counts as importing it, even though ESLint
  cannot see it. The typed RPC client is typed by `AppType`, so a feature whose
  client calls `api.<other-feature>` stops typechecking when that
  feature's controller goes: the coupling the rule exists to prevent, routed
  through the client. Where two features offer the same operation, share the
  query under `src/shared` and let each keep its own endpoint.

- **A module never imports another module, even of its own feature.** In a
  feature with several, a module may import what the feature shares, but the
  shared code imports none of its modules, so each can be changed or deleted
  alone (see [Modules in a feature](#modules-in-a-feature)).
- **The application layer composes features and does not reach past them.**
  Pages and the API server may import features, but not `src/db`: a table
  reached from there is data access that skipped the repository that owns it.
- **The API server has no UI.** It may not import components or routes; the
  route tree imports it to serve it, never the other way round.
- **`src/db` sits at the bottom.** Everything above is typed against it, so it
  may import nothing of the app's.

## Application layer

The application layer is everything outside the features: the route tree and
the API server. It composes features and owns nothing a feature could own
itself.

### Request handling

Every request enters through TanStack Start, and every API request is then
handed to Hono:

- **TanStack Start** owns the entry and exit of every request: `src/server.ts`
  builds the per-request context and sets the security headers on every
  response. It also runs pages end to end: routing, loaders and server
  rendering.
- **Hono** (`src/server/app.ts`, reached through the catch-all
  `src/routes/api/$.ts`) owns everything from middleware to endpoint for
  `/api/*`, Better Auth's endpoints included once auth
  is on. A new server endpoint is a Hono route, never a
  TanStack server function or server route.

**The request context is the single source of request data**: the request id
and the values derived from the request, such as the locale, the origin and, with auth on,
the signed-in user. Code reads
them through the package's accessors, never by reading a header or cookie
itself. Controllers read the same context, so `c.req` is only for what Hono
owns: the validated body, params and query.

### Page

A route under `src/routes/`, or `src/routes/$locale/` once the app has a URL
per locale. Responsible for arranging modules on a screen and
for starting the loaders of the modules it renders.

A page starts each module's loader and hands the result to the module as its
data. It normally does so **without awaiting**, so the module suspends on its
own and the rest of the page renders without waiting for it. That is the only
place the page calls the loader: the module's retry reloads the route, and
the router reruns the loader.

Awaiting is the exception, reserved for a page whose own behaviour depends on
the outcome: a profile page that must become a not-found page when the
profile does not exist, say. Even then, loaders the page does not branch on
are started first, so their requests overlap.

Pages carry no feature logic, no data access, and no strings belonging to a
feature. The exception is the page's own `seo` title and description, which
describe the page rather than the feature on it, and so are written at the
call site in every locale.

#### A module inside another

A module that shows another module inside its own layout does not import it.
The page passes it in, as a `ReactNode` prop or `children`, and starts the
loaders of both:

```tsx
<Todos data={todos} sidebar={<Notes data={notes} />} />
```

The outer module decides where the slot goes and knows nothing about what
fills it. It takes the prop out before spreading the rest onto its element.
Where it has to supply a value, such as the id of the row being rendered, the
prop is a function:

```tsx
<Todos
  data={todos}
  renderNotes={(todoId) => <Notes data={notes} todoId={todoId} />}
/>
```

The loader still runs in the route, once for all the rows, and never inside
that function, which would start a request on every render.

A failure in the inner module leaves the outer one standing, but not the
reverse: while the outer module is suspended or failed, nothing inside it
renders. Modules that must not depend on each other that way go side by side
on the page. If the inner piece is only
presentation, with no data or state of its own, it is a component: in the
feature's `components/`, or in `src/components` if several features use it.

### API server

`src/server/app.ts`. A Hono app under `/api` that mounts each feature's
controller under its own path, and applies the concerns that are global by
nature: error and not-found handling, CSRF protection, and,
as features are turned on, analytics, CORS, a body limit and the auth
endpoints. Its route
type, `AppType`, is the contract the typed RPC client is built from, which is
what makes a change to a controller surface as a type error at every call
site.

**CSRF is this layer's job.** Every read and write the app makes reaches the
server through it, so the protection is applied here once.

With auth on, **the actor comes from the session.** Every write, and every read of private
data, resolves its user there, through `@fransek/start/auth/session`: a route
that took an owner from the payload or the path would let anyone act as
anyone.

It serves server rendering as well as the browser. A loader runs on the
server for the first render and in the browser after it, and on the server
the RPC client calls this app in-process, inside the page's request.

## Feature layer

A feature is a directory under `src/features` named after its subject. Its files
are organised by where they run:

```
src/features/<name>/
├── <name>.tsx            View, the feature's module
├── components/           Components the view uses, never placed by a page
├── lib/                  Client-side layers
│   ├── translations.ts     Content
│   ├── store.ts            State
│   ├── client.ts           API client
│   ├── loader.ts           Loaders, for the page to start
│   └── schemas.ts          Form schemas, for a feature with no controller
└── server/               Server-side layers
    ├── controller.ts       Controller
    ├── service.ts          Service
    ├── repository.ts       Repository
    ├── gateway.ts          Gateway
    └── schemas.ts          Request schemas, shared with the form where it validates the same input
```

Not every feature has every layer. **A layer may be omitted only if the layers
it calls are also omitted.** A feature may stop at the state, at the API
client, or at the view; it may not have state that no view reads, or a
repository that nothing calls. The service is the one exception: it may be
bypassed while the layers below it remain.

That is a feature with one module, as most are. One with several gives each a
directory of its own (see [Modules in a feature](#modules-in-a-feature)).

### View

`<name>.tsx`, plus `components/` when it grows past one file. Responsible for
rendering the module's UI and handling user interaction. It holds layout,
presentation, and the wiring between user events and state. It holds no
business rules, no data access, and no literal user-facing strings.

The file wraps the view with `createModule` from
`@fransek/start/module`: an error boundary with a localized fallback and a
retry that reloads the route, and a suspense boundary with a pending state.
The shell is what makes a module safe to place anywhere: a failure inside it
degrades that module, not the page. A part inside the view that can fail on
its own may get a boundary of its own; it still recovers through the module's
retry, which a view reaches through `useModuleContext`. Parts that a page can
place side by side are better as
[modules of their own](#modules-in-a-feature).

A module that receives loader data decides what a failure looks like: either
escalate every failure to the boundary, or handle it and still render
something useful.

#### Modules in a feature

A feature is about ownership: the code that changes, and is deleted, together.
A module is about what loads and fails on its own. A feature whose parts wait,
fail or are placed separately has several modules, each in a directory under
`modules/`:

```
src/features/posts/
├── modules/
│   ├── composer/
│   │   └── composer.tsx          Writes a post
│   ├── feed/
│   │   ├── feed.tsx              Everyone's posts
│   │   └── lib/                  Its store, loader and strings
│   └── profile-posts/
│       ├── profile-posts.tsx     One author's posts
│       └── lib/
├── components/                   Shared by the modules
├── lib/                          Shared: the API client, the cache tag
└── server/                       One for the feature
```

- **What one module uses lives in its directory**, with the same `components/`
  and `lib/` as a feature has. It moves up to the feature when a second module
  needs it. `server/` is always the feature's: an API belongs to the subject.
- **A module imports its own files and what its feature shares**, never another
  module, and what the feature shares imports no module.
- **A feature with one module has no `modules/`.** Its view and layers sit at
  its root, as in the layout above. When a second module arrives, move the
  first one's view, and the layers only it uses, into `modules/<name>/`.
- **A module that needs initial data has its own loader and `data` prop**, so
  that it can wait and fail alone. A retry in one still reloads the route,
  which reruns every loader on the page whose result is not cached.
- **A feature is about one subject.** A module that could be deleted without
  the rest noticing probably belongs elsewhere. A `dashboard` feature that
  collects unrelated modules because they share a page is what this rule is
  against.
- **A module belongs to the feature whose data it is about**, not to the page
  it appears on. `profile-posts` is on the profile page but changes when posts
  do, not when profiles do, so it is in `posts`. The page is where it meets the
  modules of `profile`. If that does not settle it, ask whose data it writes or
  mostly reads; if that does not either, it is a feature of its own.

Place modules side by side on the page: one rendered inside another does not
show while the outer one is loading or has failed.

What the modules of a feature share stays in the feature, not in `src/shared`.
The composer is on both the home page and the profile page, and need not know
which list is below it. By default it drops what the lists cached and reloads
the page's loaders:

```ts
// modules/composer/composer.tsx
const [error] = await client.createPost(text);
invalidateTags(POSTS_TAG); // from the feature's lib/cache.ts
if (error) return setError(error);
await router.invalidate();
```

That fetches every uncached loader on the page again, and a feed with infinite
scroll loses the pages after the first. There, keep the `invalidateTags`, for
the list that is not on screen, and announce the post instead of reloading:

```ts
// lib/event-bus.ts, shared by the three modules
export const postsBus = createEventBus<{ created: Post }>();

// modules/composer/composer.tsx, instead of router.invalidate()
postsBus.emit("created", post);

// modules/feed/feed.tsx, whose store holds the posts it has loaded
useEvent(postsBus, "created", store.actions.prepend);

// modules/profile-posts/profile-posts.tsx
useEvent(postsBus, "created", (post) => {
  if (post.authorId === authorId) store.actions.prepend(post);
});
```

### Content

`lib/translations.ts`. The feature's strings, declared once per supported
locale and typed so that a missing key is a type error. The view reads them
with a hook; code outside React, such as a message built on the server, reads
them with `getTranslation`. Strings belong to whatever renders them: a feature
owns its own, and so does a shared component in `src/components`.

### State

`lib/store.ts`. The feature's state and the client-side transitions over it,
once the view's own React state is not enough. State is where an interaction
becomes a sequence: validate, apply an optimistic update, call the API
client, roll back or reconcile. Apart from the loader, it is the only layer
that calls the API client, and it exposes state and actions to the view,
never a request or a response. Failures are held as values, leaving the view
to choose between rendering the message inline and escalating to the
boundary.

**A store is global by default**: one instance at the top level of its file, so every
component in the feature reads and writes the same state. Creating one per
rendered instance needs one of two reasons: it is built from loader data, or
the module renders more than once at a time with separate state. Global state
outlives a mount, so where that is unwanted the store resets itself when its
last subscriber leaves.

#### Crossing feature boundaries

Sometimes features on one page depend on the same piece of state, as when the
charts of a dashboard all follow one date range. None of them may reach into
another. First check that the boundary is real: parts about one subject, which
would be deleted together, are one feature, even if they load and fail apart or
sit on different pages (see [Modules in a feature](#modules-in-a-feature)). Size
alone is no reason to split.

Where the boundary is real, ask what is being shared and who owns it, and take
the first of these that fits:

1. **Server data: don't share it.** Each feature loads its own through its own
   endpoint, with the query under `src/shared` if they need the same one.
   After a write, `invalidateTags` drops what the loaders cached, and
   `router.invalidate()` reruns the page's loaders.
2. **What the user is looking at** (a date range, a filter, the selected
   item): **the URL.** The page declares it in `validateSearch`, hands it to
   the loaders through `loaderDeps`, and passes it to modules as props. Links,
   the back button and server rendering then work without further code.
3. **State of the page that does not belong in a URL** (what is hovered, an
   unsaved selection): **the page component.** It holds the value in React
   state and passes the modules the value and a callback.
4. **Something happened, and others may react** ("todo created"): **an event**,
   with `createEventBus` from `@fransek/start/event` and the bus in
   `src/shared`. The listener keeps what it needs in its own state. Missing the
   event must be harmless.
5. **Live state that several features read and write**, where props would
   re-render too much or need too much wiring: **a small store** in
   `src/shared/<subject>`, named after the subject and exposing actions rather
   than a raw setter.

**Don't sync state with events.** A listener that arrives late has missed them,
so if it needs the current value, that value is state and belongs in 2, 3 or 5.
Reaching for the bus's `replay` is often the sign.

Whichever it is, each module should still render sensibly alone, given only
its props. A feature's own state never belongs in `src/shared`, however
plausible a second reader sounds.

An example of each, in the same order:

##### 1. Server data: a post count

`profile` shows how many posts its user has written, which changes when the
`posts` feature creates one. Each has its own endpoint. All they share is the
tag, in `src/shared/cache/tags.ts`, which `profile` puts on its loader:

```ts
// src/features/profile/lib/loader.ts
export const loadProfile = createLoader(client.getProfile, {
  cache: { maxAge: 60_000, tags: [POSTS_TAG] },
});

// In the posts feature, after creating a post
invalidateTags(POSTS_TAG);
await router.invalidate();
```

`posts` does not know who shows its data, and `profile` is fresh whether or not
it was on screen. Without `invalidateTags`, a cached loader would hand the
reload its old result.

##### 2. The URL: a date range

`revenue` and `orders` on a dashboard follow the same range:

```tsx
// src/routes/dashboard.tsx, with ranges = ["week", "month", "year"] as const
// in src/shared/reports/range.ts
export const Route = createFileRoute("/dashboard")({
  validateSearch: z.object({
    range: z.enum(ranges).default("month").catch("month"),
  }),
  loaderDeps: ({ search }) => ({ range: search.range }),
  loader: ({ deps }) => ({
    revenue: loadRevenue(deps.range),
    orders: loadOrders(deps.range),
  }),
  component: DashboardPage,
});

function DashboardPage() {
  const { range } = Route.useSearch();
  const { revenue, orders } = Route.useLoaderData();
  const navigate = Route.useNavigate();

  return (
    <>
      <RangePicker
        value={range}
        onChange={(next) =>
          void navigate({ search: (prev) => ({ ...prev, range: next }) })
        }
      />
      <Revenue data={revenue} />
      <Orders data={orders} />
    </>
  );
}
```

Return from `loaderDeps` only what a loader uses: a change to any of it reruns
every loader on the route, and a change to the rest of the URL reruns none.
While the new data loads, each module keeps showing the old, although its other
props have already changed.

##### 3. The page component: a highlighted day

Hovering a day in one chart highlights it in the other. It is not worth a
link, so the dashboard page holds it:

```tsx
// In DashboardPage
const [day, setDay] = useState<string | null>(null);

<Revenue data={revenue} highlightedDay={day} onHighlightDay={setDay} />
<Orders data={orders} highlightedDay={day} onHighlightDay={setDay} />
```

##### 4. An event: an onboarding step

`onboarding` shows a checklist, and ticks off "Write your first post" when it
hears of one:

```ts
// src/shared/posts/event-bus.ts
export const postBus = createEventBus<{ "post:created": { id: number } }>();

// In the posts feature
postBus.emit("post:created", { id: post.id });

// In the onboarding feature, whose store holds the completed steps
useEvent(postBus, "post:created", () => store.actions.complete("first-post"));
```

Missing the event is harmless: the checklist loads its progress from the server,
so one that was not on screen is right on the next visit. The event only makes
the step tick at once.

##### 5. A shared store: the highlighted day, outgrown

When many charts read and write the day of example 3, and each hover renders
the whole page, the page creates a store and passes that instead:

```tsx
// src/shared/reports/highlight-store.ts
export const createHighlightStore = () =>
  createStore({
    initialState: { day: null as string | null },
    actions: ({ set }) => ({
      highlight: (day: string) => set({ day }),
      clear: () => set({ day: null }),
    }),
  });

export type HighlightStore = ReturnType<typeof createHighlightStore>;

// In DashboardPage
const [highlight] = useState(createHighlightStore);

<Revenue data={revenue} highlight={highlight} />
<Orders data={orders} highlight={highlight} />

// In each module, which re-renders only when the day changes
const day = useStore(highlight, (state) => state.day);
```

Create it in the page component, not in the loader, whose result has to be
serialized. A store at the top level of a file in `src/shared` is one instance for every
request the server handles, so it is safe only if it starts the same for
everyone and is written only in the browser. State that depends on the user,
the request or the page is created per page, as here.

### API client

`lib/client.ts`. A thin, stateless set of functions over the typed RPC
client, each returning a `Result`, so a rejected request, an error response
and an unparseable body all arrive in the same shape. A call to a third-party
browser SDK belongs here too, wrapped the same way.

### Loader

`lib/loader.ts`. The API client function that fetches a module's initial
data, from a `GET` route on the feature's controller, wrapped with
`createLoader` from `@fransek/start/api`. That makes a failure safe to carry
from the server to the browser, and optionally caches the result. Either way
it runs, it is a request to the controller, so the input is validated, the
viewer comes from the session, and a failure has a status like any other
call's.

**A loader has a file of its own, apart from the view.** Pages are split into
chunks, but their loaders stay in the bundle every visitor downloads, along
with everything a loader's file imports. A loader in the view's file would
take the whole view with it, so that bundle would grow with every feature.
From the view's file, a page imports only the view; anything else it needs
from a feature comes from `lib/`.

### Controller

`server/controller.ts`. Routing, validation and serialization of the feature's
slice of the API. Each route validates its input, hands it to the service,
and serializes the returned `Result`. Controllers decide status codes and
nothing else. Request schemas live in `server/schemas.ts`, and the view may
import one to validate the same field in a form, so the two never disagree.

A controller is reachable only once it is mounted in `src/server/app.ts`.

### Service

`server/service.ts`. Server-side business logic and orchestration: combining
repositories or gateways, enforcing a rule, turning an ambiguous result into
a definite one (a payment "pending" too long into a failure, say). It composes `Result`
values and returns one; it never touches a database driver or an HTTP client.

Who is asking is one of those decisions, so the service resolves the actor
itself, with `getUser` or `requireUser` from `@fransek/start/auth/session`,
rather than taking a user id from the controller.

It is the one layer that may be **omitted and bypassed** while the layers
below it remain, when a feature reads from a single source and makes no
decision about the result. Introduce it the moment a second source or a real
decision appears; needing to know who is asking is one.

### Repository

`server/repository.ts`. The feature's database queries, including the column
projection: it selects only what is rendered, so a result never carries
fields the client had no business receiving. Every query goes through
`runQuery` or `runQueryRow` from `@fransek/start/db`, which turn a driver failure
into an `AppError`. It holds no business rules. An empty list is a fact, not a
failure; a single row that is missing is a `NOT_FOUND`, which `runQueryRow`
returns when given `notFound`. The tables come from `src/db/schema.ts`.

### Gateway

`server/gateway.ts`. The repository's counterpart for anything outside the
app: an HTTP API, a third-party SDK, a queue. It owns the call, the
credentials and the request shape, and translates the foreign error into an
`AppError` and the foreign payload into the feature's own types.

## Cross-cutting concerns

### Errors

Every layer returns a `Result` (`evercatch`), and its error half is always an
`AppError`. The error is created where the failure originates (the repository
for a query, the gateway for a third-party call, the API client for a
request) and layers above propagate it unchanged unless they have something
to add. Its type sets the HTTP status, the default message and whether it is
reported; only its public view crosses the network, and it is rebuilt on the
other side.

### Testing

Tests are colocated with what they test as `<file>.test.ts`, and each targets
a single layer with the layer it calls mocked. Where a layer's contract
includes a detail its callers depend on, the test asserts it: that a
repository selects only the columns the view renders, that a service gives
a signed-out visitor an empty list rather than a failure.

## Adding or removing a feature

The `start-module` skill has the steps, with a worked example of every layer.
