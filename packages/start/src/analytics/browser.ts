import type { PostHog } from "posthog-js";
import posthog from "posthog-js";
import { analyticsProxy } from "virtual:@fransek/start/enabled-features";
import config from "../app/config";
import { clientEnv } from "../env/client";
import { EVENTS } from "../vite/analytics-proxy";

// Only ever imported dynamically, by `load.ts`: a static import of this file
// puts the whole SDK in the bundle every page loads.

/** Sends to PostHog through the app itself, past adblockers. */
const viaProxy = (proxy: NonNullable<typeof analyticsProxy>) => ({
  api_host: proxy.path,
  ui_host: proxy.uiHost,
  rewriteRequestPath: (url: URL) => {
    if (url.pathname === proxy.path + EVENTS.path) {
      url.pathname = proxy.path + EVENTS.alias;
    }
    return url;
  },
});

/** Starts the browser SDK. `withPostHog` calls it, once. */
export function initPostHog(key: string): PostHog {
  posthog.init(key, {
    ...(analyticsProxy
      ? viaProxy(analyticsProxy)
      : {
          api_host: clientEnv.VITE_POSTHOG_HOST || "https://us.i.posthog.com",
        }),
    person_profiles: "identified_only",
    defaults: "2025-11-30",
    // The password-reset page is opened with `?token=`, a live credential, in
    // its URL. It is stripped once read, but anything captured before that
    // would carry it in `$current_url`.
    mask_personal_data_properties: true,
    custom_personal_data_properties: ["token"],
    // Nothing is captured or stored until `setAnalyticsConsent` records an
    // answer, and a refusal still counts visits, without cookies.
    ...(config.analytics?.requireConsent && {
      cookieless_mode: "on_reject" as const,
    }),
  });
  return posthog;
}
