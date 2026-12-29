import type { NavigateOptions } from "@tanstack/react-router";
import { useRouter } from "@tanstack/react-router";
import { useCallback } from "react";
import { identifyUser } from "../app/features";
import { clearPromiseCaches } from "../cache/cache";
import { forgetSession, getSession } from "./loader";

/**
 * Brings every view up to date after the browser's session has changed: the
 * one call a sign-in, sign-out, or anything else that changes who is signed in
 * makes once it has succeeded. Changing the cookie tells the router nothing,
 * and `useSession` reads the root route's context.
 *
 * Pass `navigateTo` to leave the page first — a sign-out does, since the page
 * being left may need the session that has just ended. The root route asks for
 * the new session before that navigation renders anything.
 *
 * Whoever is signed in now is also identified to analytics, which otherwise
 * only happens when a page loads.
 */
export function useReloadSession() {
  const router = useRouter();

  return useCallback(
    async (navigateTo?: NavigateOptions) => {
      // Both caches before anything loads: a cached promise or route match
      // from before the change belongs to the previous visitor, and the router
      // would render it while reloading — home with the signed-out visitor's
      // empty list, until the user's own todos arrived.
      clearPromiseCaches();
      forgetSession();
      router.clearCache();
      // Not awaited, so analytics never holds up the page. The root route's own
      // request for the session shares this one.
      void identifySessionUser();
      if (navigateTo) await router.navigate(navigateTo);
      // Still needed after a navigation: a parent the next page shares with
      // the one left stays mounted with what it loaded for the old session.
      // The caches the navigation filled make this cheap.
      await router.invalidate();
    },
    [router],
  );
}

// Signed out, there is nobody to identify: `signOut` has reset the identity.
async function identifySessionUser() {
  const user = await getSession();
  if (user) identifyUser(user.id, { email: user.email, name: user.name });
}
