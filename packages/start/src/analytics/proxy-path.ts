import config from "../app/config";
import { clientEnv } from "../env/client";

// What the browser and the server have to agree on for PostHog's requests to go
// through the app. Both read `VITE_POSTHOG_HOST` as it was at build, so a
// server started with another value cannot send events to the wrong region.

const DEFAULT_PATH = "/api/relay";

/** The PostHog Cloud region of a host, or `undefined` for any other host. */
function cloudRegion(host = "https://us.i.posthog.com") {
  const [, name] =
    /^(us|eu|app)(?:\.i)?\.posthog\.com$/.exec(new URL(host).hostname) ?? [];
  // The original address, from before there were regions.
  return name === "app" ? "us" : name;
}

function resolveProxy() {
  const path = config.analytics?.proxy ?? DEFAULT_PATH;
  const region = cloudRegion(clientEnv.VITE_POSTHOG_HOST);
  // Any other host is a proxy already, or a PostHog of one's own, which does
  // not divide its paths between hosts as PostHog Cloud does.
  if (path === false || !region) return undefined;
  return {
    path: path.replace(/\/+$/, ""),
    /** Takes events and feature flag calls. */
    ingestHost: `https://${region}.i.posthog.com`,
    /** Serves the SDK's scripts and the project's remote config. */
    assetsHost: `https://${region}-assets.i.posthog.com`,
    /** The PostHog app, which the toolbar links to. */
    uiHost: `https://${region}.posthog.com`,
  };
}

/** How the browser's PostHog requests are proxied, or `undefined` if not. */
export const analyticsProxy = resolveProxy();

/**
 * Hides which PostHog endpoint a proxied request is for. Being on the app's
 * own domain is not enough: blocklists also match PostHog's paths on any
 * domain, `/i/v0/e/` for one. Encoded rather than mapped to names of our own,
 * so an endpoint a later SDK adds works too.
 */
export function encodeProxyUrl(url: URL, proxyPath: string) {
  if (url.pathname.startsWith(`${proxyPath}/`)) {
    const encoded = btoa(url.pathname.slice(proxyPath.length))
      .replaceAll("+", "-")
      .replaceAll("/", "_")
      .replaceAll("=", "");
    url.pathname = `${proxyPath}/${encoded}`;
  }
  return url;
}

/** The PostHog path in a URL from `encodeProxyUrl`, or `undefined` in any other. */
export function decodeProxyPath(pathname: string, proxyPath: string) {
  const encoded = pathname.slice(proxyPath.length + 1);
  try {
    const path = atob(encoded.replaceAll("-", "+").replaceAll("_", "/"));
    return path.startsWith("/") ? path : undefined;
  } catch {
    return undefined;
  }
}
