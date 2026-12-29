import { PostHogProvider as BasePostHogProvider } from "@posthog/react";
import posthog from "posthog-js";
import type { ReactNode } from "react";
import { analyticsProxy } from "virtual:@fransek/start/enabled-features";
import config from "../app/config";
import { getClientUser } from "../app/features";
import { clientEnv } from "../env/client";
import { EVENTS } from "../vite/analytics-proxy";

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

if (typeof window !== "undefined" && clientEnv.VITE_POSTHOG_KEY) {
  posthog.init(clientEnv.VITE_POSTHOG_KEY, {
    ...(analyticsProxy
      ? viaProxy(analyticsProxy)
      : {
          api_host: clientEnv.VITE_POSTHOG_HOST || "https://us.i.posthog.com",
        }),
    person_profiles: "identified_only",
    capture_pageview: false,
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
    loaded: async (client) => {
      // Without auth there is nobody to identify, and this resolves `null`.
      const user = await getClientUser();
      if (user) {
        client.identify(user.id, { email: user.email, name: user.name });
      }
    },
  });
}

interface PostHogProviderProps {
  children: ReactNode;
}

export default function PostHogProvider({ children }: PostHogProviderProps) {
  return <BasePostHogProvider client={posthog}>{children}</BasePostHogProvider>;
}
