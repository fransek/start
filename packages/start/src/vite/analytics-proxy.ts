/** Where the browser finds PostHog, once proxied. */
export interface AnalyticsProxy {
  /** The path on the app's own domain. */
  path: string;
  /** The PostHog app, which the toolbar links to. */
  uiHost: string;
}

/** The part of Nitro the proxy needs, which an app need not have installed. */
interface Nitro {
  options: { routeRules: Record<string, object> };
}

/**
 * Where PostHog receives events, and the name the browser calls it by under
 * the proxy: blocklists match PostHog's own path on any domain. `/e/` is its
 * older path, which the SDK uses until its config has arrived. It is renamed
 * too, so that a list taking it up does not cost the first events of a page.
 */
export const EVENTS = {
  path: "/i/v0/e/",
  earlyPath: "/e/",
  alias: "/events",
};

/** The PostHog Cloud region of a host, or `undefined` for any other host. */
function cloudRegion(host: string) {
  const name = /^https:\/\/(us|eu|app)(?:\.i)?\.posthog\.com\/?$/.exec(
    host,
  )?.[1];
  // The original address, from before there were regions.
  return name === "app" ? "us" : name;
}

/**
 * The proxy for `host`, as Nitro route rules, or `undefined` for a host that is
 * not PostHog Cloud's: that is a proxy already, or a PostHog of one's own.
 */
export function createAnalyticsProxy(path: string, host?: string) {
  const region = cloudRegion(host || "https://us.i.posthog.com");
  if (!region) return undefined;

  const ingest = `https://${region}.i.posthog.com`;
  const assets = `https://${region}-assets.i.posthog.com`;
  const rule = (to: string) => ({
    proxy: {
      to,
      // The app's own, which a request to its domain carries: the session, a
      // URL that may hold a password reset token, and Vercel's credentials.
      filterHeaders: [
        "cookie",
        "authorization",
        "referer",
        "x-vercel-oidc-token",
      ],
    },
    // Should PostHog answer with a page, it must not run as one of the app's.
    headers: { "content-security-policy": "sandbox" },
  });
  const proxy: AnalyticsProxy = {
    path,
    uiHost: `https://${region}.posthog.com`,
  };

  return {
    proxy,
    // Nitro picks the most specific rule, whatever their order.
    addTo(nitro: Nitro) {
      Object.assign(nitro.options.routeRules, {
        [`${path}/static/**`]: rule(`${assets}/static/**`),
        [`${path}/array/**`]: rule(`${assets}/array/**`),
        [path + EVENTS.alias]: rule(ingest + EVENTS.path),
        [`${path}/**`]: rule(`${ingest}/**`),
      });
    },
  };
}
