import { enabledFeatures } from "../app/enabled-features";
import { clientEnv } from "../env/client";
import { AppError } from "../error/error";
import { analyticsProxy, decodeProxyPath } from "./proxy-path";

// Listed rather than copied with exceptions: the request is to the app's own
// domain, so it carries the session cookie, and whatever the host adds for the
// app alone, such as Vercel's OIDC token.
const REQUEST_HEADERS = [
  "accept",
  "accept-language",
  "content-encoding",
  "content-type",
  "if-modified-since",
  "if-none-match",
  "origin",
  "user-agent",
  // The visitor's address, which PostHog locates them by.
  "x-forwarded-for",
];

// `fetch` has decoded the body, so the first two no longer describe it. The
// cookies would be set on the app's domain.
const DROPPED_RESPONSE_HEADERS = [
  "content-encoding",
  "content-length",
  "connection",
  "keep-alive",
  "set-cookie",
  "transfer-encoding",
];

const TIMEOUT_MS = 30_000;

function forwardedHeaders(request: Request) {
  const headers = new Headers();
  for (const [name, value] of request.headers) {
    if (REQUEST_HEADERS.includes(name) || name.startsWith("posthog-")) {
      headers.set(name, value);
    }
  }
  // Newer SDKs send the project key here; anything else is the app's.
  const authorization = request.headers.get("authorization");
  if (authorization === `Bearer ${clientEnv.VITE_POSTHOG_KEY}`) {
    headers.set("authorization", authorization);
  }
  return headers;
}

/**
 * Forwards a request the browser's PostHog SDK made to the app on to PostHog,
 * or returns `undefined` for any other request. Server-only.
 *
 * `createStartEntry` calls it before anything else sees the request. An entry
 * written by hand has to do the same, or turn `analytics.proxy` off. Send the
 * response through `withSecurityHeaders`: its policy is what stops a page from
 * PostHog running scripts on the app's own origin.
 */
export function proxyAnalytics(
  request: Request,
): Promise<Response> | undefined {
  if (
    !analyticsProxy ||
    !enabledFeatures.analytics ||
    !clientEnv.VITE_POSTHOG_KEY
  ) {
    return undefined;
  }
  const { pathname, search } = new URL(request.url);
  if (!pathname.startsWith(`${analyticsProxy.path}/`)) return undefined;

  const path = decodeProxyPath(pathname, analyticsProxy.path);
  if (!path) return undefined;

  const host = /^\/(static|array)\//.test(path)
    ? analyticsProxy.assetsHost
    : analyticsProxy.ingestHost;
  // Joined as text: resolved against the host, a path of `//example.com` would
  // be a request to example.com.
  return forward(request, new URL(host + path + search));
}

async function forward(request: Request, url: URL) {
  try {
    const response = await fetch(url, {
      method: request.method,
      headers: forwardedHeaders(request),
      body: request.body,
      // Followed here, a redirect could lead anywhere.
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      // Required to stream a body, and missing from the DOM's types.
      ...{ duplex: "half" },
    });
    const headers = new Headers(response.headers);
    for (const name of DROPPED_RESPONSE_HEADERS) headers.delete(name);
    return new Response(response.body, { status: response.status, headers });
  } catch (error) {
    AppError.from(error, AppError.Type.EXTERNAL, {
      description: "Proxying a request to PostHog",
      severity: AppError.Severity.WARNING,
      context: { url: url.origin + url.pathname },
      // It would go to the service that just failed.
      capture: false,
    });
    return new Response(null, { status: 502 });
  }
}
