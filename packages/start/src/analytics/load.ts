import type { PostHog } from "posthog-js";
import { clientEnv } from "../env/client";

let client: Promise<PostHog> | undefined;

/**
 * Calls `fn` with the initialized browser SDK, loading it on the first call.
 * It is the largest thing the package would otherwise put in every page's
 * bundle, so nothing may import it statically.
 *
 * Calls made while it loads run in order once it has, so an early event, a
 * sign-in or an answer to the consent prompt is not lost. Without a key, or on
 * the server, `fn` is never called.
 */
export function withPostHog(fn: (posthog: PostHog) => void) {
  const key = clientEnv.VITE_POSTHOG_KEY;
  if (typeof window === "undefined" || !key) return;

  client ??= import("./browser").then(({ initPostHog }) => initPostHog(key));
  // A failed load is a content blocker or a lost connection. The page works
  // without analytics, so there is nothing to report, or to report it to.
  void client.then(fn, () => {});
}
