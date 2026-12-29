import type { PostHog } from "posthog-js";
import { withPostHog } from "./load";

type Method = (...args: unknown[]) => unknown;

const call = (posthog: PostHog, name: string, args: unknown[]) =>
  (posthog as unknown as Record<string, Method>)[name](...args);

// What a client that has not started has to say when it is read. The hooks in
// `@posthog/react` read `config` and `featureFlags` while rendering.
const state: Record<string, unknown> = {
  __loaded: false,
  config: undefined,
  featureFlags: { hasLoadedFlags: false, getFlags: () => [] },
};

/**
 * Stands in for the browser SDK until it has loaded, as what `usePostHog`
 * returns: every method call is passed on once it has. One that reads
 * something returns `undefined` instead, as PostHog's own do before `init`.
 */
export const pendingClient = new Proxy(
  {},
  {
    get(_, name) {
      // Symbols, and `then`, are JavaScript asking what kind of object it is.
      if (typeof name === "symbol" || name === "then") return undefined;
      if (name in state) return state[name];
      // `onFeatureFlags` and the like return a function that unsubscribes.
      if (/^on[A-Z]/.test(name)) {
        return (...args: unknown[]) => subscribe(name, args);
      }
      // Nothing to pass on: the caller wants the answer now.
      if (/^(get|is|has)[A-Z_]/.test(name)) return () => undefined;
      return (...args: unknown[]) =>
        withPostHog((posthog) => void call(posthog, name, args));
    },
  },
) as PostHog;

function subscribe(name: string, args: unknown[]) {
  let cancelled = false;
  let unsubscribe: unknown;
  withPostHog((posthog) => {
    if (!cancelled) unsubscribe = call(posthog, name, args);
  });
  return () => {
    cancelled = true;
    if (typeof unsubscribe === "function") unsubscribe();
  };
}
