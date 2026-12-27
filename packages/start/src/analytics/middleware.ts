import { waitUntil } from "@vercel/functions";
import type { Context, Next } from "hono";
import { matchedRoutes, routePath } from "hono/route";
import { ERROR_ID_HEADER, REQUEST_ID_HEADER } from "../api/headers";
import { isInProcessRequest } from "../api/in-process";
import { getRequestId } from "../api/utils";
import { phServerClient } from "./client";
import { getDistinctId } from "./distinct-id";
import { maskUrl } from "./url";

export { ERROR_ID_HEADER, REQUEST_ID_HEADER };
const AUTH_PATH = "/api/auth/";

/**
 * The pattern of the route that handled the request, read after `next()`.
 * `routePath(c)` names it under Hono 4 only: from Hono 5 it is the calling
 * middleware's own path, `/api/*`. The last match is no substitute, since for
 * `/users/me` that is a `/users/:id` registered after it. So this takes the
 * first match for a specific method, which middleware never is, and falls back
 * to the last match for an `.all()` route or a path nothing handles.
 */
function respondingRoute(c: Context) {
  const handler = matchedRoutes(c).find(({ method }) => method !== "ALL");
  return handler?.path ?? routePath(c, -1);
}

export interface AnalyticsMiddlewareOptions {
  /**
   * Leaves a request out of the log when it returns true. Called before the
   * request is handled, so only what was asked for is known, not the outcome.
   */
  skip?: (c: Context) => boolean;
}

/**
 * Hono middleware that records an `api_request` event for every request, but
 * those `skip` leaves out. Skipping a route here rather than mounting it before
 * the middleware keeps the ones mounted after it (CORS, CSRF, the body limit)
 * covering the route. An `AppError` still reports itself.
 *
 * @example
 * app.use(
 *   createAnalyticsMiddleware({ skip: (c) => c.req.path === "/api/votes" }),
 * );
 */
export function createAnalyticsMiddleware({
  skip,
}: AnalyticsMiddlewareOptions = {}) {
  return (c: Context, next: Next) => recordRequest(c, next, skip);
}

/** `createAnalyticsMiddleware` with nothing skipped. */
export const analyticsMiddleware = createAnalyticsMiddleware();

async function recordRequest(
  c: Context,
  next: Next,
  skip: AnalyticsMiddlewareOptions["skip"],
) {
  // Server rendering calls the API in-process for every loader on the page, and
  // recording those would spend the PostHog quota on plumbing. The page view is
  // the event there, and a failure still reports itself as an `AppError`.
  if (isInProcessRequest(c.req.raw)) return next();
  const requestId = getRequestId() ?? crypto.randomUUID();
  c.res.headers.set(REQUEST_ID_HEADER, requestId);
  if (skip?.(c)) return next();
  const start = performance.now();

  await next();

  const ms = Math.round(performance.now() - start);
  const route = respondingRoute(c);
  // Better Auth carries live credentials in its paths and queries: the emailed
  // reset link is `/api/auth/reset-password/<token>`, and the token still works
  // until the form posts, so anyone reading PostHog could take the account over.
  // Its route pattern says which endpoint it was without saying anything more.
  const path = c.req.path.startsWith(AUTH_PATH) ? route : c.req.path;
  const url = new URL(c.req.url);
  url.pathname = path;

  waitUntil(
    phServerClient.captureImmediate({
      event: "api_request",
      distinctId: getDistinctId(),
      properties: {
        ms,
        route,
        path,
        url: maskUrl(url),
        endpoint: `${c.req.method} ${route}`,
        method: c.req.method,
        status: c.res.status,
        ok: c.res.status < 400,
        success: c.res.status < 500,
        errorId: c.res.headers.get(ERROR_ID_HEADER),
        requestId,
      },
    }),
  );
}
