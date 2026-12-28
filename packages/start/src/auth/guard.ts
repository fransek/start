import type { ParsedLocation } from "@tanstack/react-router";
import { notFound } from "@tanstack/react-router";
import type { RoleRequirement } from "./role";
import { hasRole } from "./role";
import { sessionFromContext } from "./root-route";
import type { SerializedSessionUser } from "./session";

/** What a guard needs from a route's `beforeLoad` options. */
export interface GuardOptions {
  context: object;
  location: Pick<ParsedLocation, "href">;
}

/** Who `requireSignedIn` lets through, and where it sends everyone else. */
export interface RequireSignedInOptions {
  /** Builds the redirect for a signed-out visitor from the page they asked for. */
  signIn: (returnTo: string) => unknown;
  /** The role the page is for, or a list of which any one is enough. */
  role?: RoleRequirement;
  /**
   * Builds what is thrown for a signed-in visitor without `role`, such as a
   * redirect. Default: `notFound()`, a 404 page.
   */
  forbidden?: (session: SerializedSessionUser) => unknown;
}

/**
 * For the `beforeLoad` of a page only a signed-in visitor may open: returns
 * `{ session }` with the user, so the page and its children read it without a
 * `null` check. A signed-out visitor is sent to `signIn` instead, which builds
 * the redirect from the page they asked for, so the app keeps its own sign-in
 * route and search param and the router checks them:
 *
 * ```ts
 * beforeLoad: (options) =>
 *   requireSignedIn(options, {
 *     signIn: (returnTo) =>
 *       redirect({
 *         to: "/$locale/sign-in",
 *         params: options.params,
 *         search: { redirect: returnTo },
 *       }),
 *   }),
 * ```
 *
 * The sign-in page reads the path back through `returnPath`. A layout route
 * with this in its `beforeLoad` protects every page under it.
 *
 * With `role`, a signed-in visitor without that role gets the not-found page,
 * or what `forbidden` builds. This decides which page to show, from a session
 * that can be minutes old. What keeps the page's data from them is the API
 * behind it, with `roleGuard` or `requireRole`.
 */
export function requireSignedIn(
  options: GuardOptions,
  { signIn, role, forbidden = () => notFound() }: RequireSignedInOptions,
): { session: SerializedSessionUser } {
  const session = sessionFromContext(options.context);
  if (!session) throw signIn(options.location.href);
  if (role !== undefined && !hasRole(session, role)) throw forbidden(session);
  return { session };
}

/**
 * For the `beforeLoad` of a page only a signed-out visitor needs, such as
 * sign-in: a signed-in visitor is sent to `home` instead.
 *
 * ```ts
 * beforeLoad: (options) =>
 *   redirectSignedIn(options, {
 *     home: () => redirect({ to: "/$locale", params: options.params }),
 *   }),
 * ```
 */
export function redirectSignedIn(
  options: Pick<GuardOptions, "context">,
  { home }: { home: (session: SerializedSessionUser) => unknown },
): void {
  const session = sessionFromContext(options.context);
  if (session) throw home(session);
}
