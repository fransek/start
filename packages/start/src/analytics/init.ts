import posthog from "posthog-js";
import { analyticsProxy } from "virtual:@fransek/start/enabled-features";
import config from "../app/config";
import { getClientUser } from "../app/features";
import { clientEnv } from "../env/client";
import { deploymentEnv } from "../env/deployment";
import { EVENTS } from "../vite/analytics-proxy";

/** Where PostHog keeps the visitor's answer: its own default, spelled out. */
const consentKey = `__ph_opt_in_out_${clientEnv.VITE_POSTHOG_KEY}`;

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

function hasAnswered() {
  try {
    return localStorage.getItem(consentKey) !== null;
  } catch {
    // Storage is blocked, so there is no answer from an earlier visit.
    return false;
  }
}

async function identifyCurrentUser() {
  // Without auth there is nobody to identify, and this resolves `null`.
  const user = await getClientUser();
  // Read after the wait, in case the visitor answered in the meantime. PostHog
  // would send the id and email of a visitor who refused, too.
  if (user && posthog.get_explicit_consent_status() !== "denied") {
    posthog.identify(user.id, { email: user.email, name: user.name });
  }
}

function init() {
  if (!clientEnv.VITE_POSTHOG_KEY || posthog.__loaded) return;

  posthog.init(clientEnv.VITE_POSTHOG_KEY, {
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
    // A refusal still counts visits, without cookies.
    ...(config.analytics?.requireConsent && {
      cookieless_mode: "on_reject" as const,
      consent_persistence_name: consentKey,
    }),
    loaded: () => void identifyCurrentUser(),
  });

  // Only PostHog's script tag sets this, and its browser extensions look for
  // it. Left out in production, where nothing should come to rely on it.
  if (deploymentEnv !== "production") {
    Object.assign(window, { posthog });
  }
}

/**
 * Starts PostHog, unless the visitor has yet to answer the consent prompt.
 * Cookieless mode alone is not enough then: it holds events back, but PostHog
 * asks for its config and feature flags as soon as it starts, with a random id
 * for the visitor.
 */
export function startPostHog() {
  if (config.analytics?.requireConsent && !hasAnswered()) return;
  init();
}

/** Records the visitor's answer, starting PostHog if it was waiting for one. */
export function answerConsent(granted: boolean) {
  const wasRunning = posthog.__loaded;
  // Its first request is not sent before the answer below is recorded.
  init();

  if (!granted) {
    posthog.opt_out_capturing();
    return;
  }
  posthog.opt_in_capturing();
  // Left out for as long as the visitor refused. Starting does it otherwise.
  if (wasRunning) void identifyCurrentUser();
}
