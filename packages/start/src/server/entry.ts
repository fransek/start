import { getRequest } from "@tanstack/react-start/server";
import type { ServerEntry } from "@tanstack/react-start/server-entry";
import handler, { createServerEntry } from "@tanstack/react-start/server-entry";
import { proxyAnalytics } from "../analytics/proxy";
import type { ServeApi } from "../api/in-process";
import { createInProcessFetch } from "../api/in-process";
import type { RequestContext } from "../request/context";
import { createRequestContext } from "../request/create";
import { withSecurityHeaders } from "../security/headers";

export type StartEntryOptions = {
  /** The app's Hono API, `app` from `#/server/app`, called in-process during SSR. */
  app: { fetch: ServeApi };
  /**
   * Changes a response on its way out, pages and API alike. It runs after the
   * security headers are set, so it can change those too, and what it returns
   * is sent as it is: return `response` itself, whose headers are mutable, or
   * a copy that keeps them.
   */
  onResponse?: (
    response: Response,
    info: { request: Request; context: RequestContext },
  ) => Response | Promise<Response>;
};

/**
 * The TanStack Start server entry, the default export of `src/server.ts`.
 * Server-only.
 *
 * Every request gets a request context, which the package's accessors and the
 * RPC client read during server rendering, and every response the security
 * headers, with the content security policy naming that context's nonce. With
 * analytics on, it also passes the browser's PostHog requests on to PostHog.
 */
export function createStartEntry({
  app,
  onResponse,
}: StartEntryOptions): ServerEntry {
  const fetchApi = createInProcessFetch(
    (request) => app.fetch(request),
    getRequest,
  );

  return createServerEntry({
    async fetch(request) {
      const context = createRequestContext(request, { fetchApi });
      const response = withSecurityHeaders(
        // First, so the app's middleware neither redirects these nor counts
        // them against a visitor.
        await (proxyAnalytics(request) ?? handler.fetch(request, { context })),
        context.nonce,
      );
      return onResponse ? onResponse(response, { request, context }) : response;
    },
  });
}
