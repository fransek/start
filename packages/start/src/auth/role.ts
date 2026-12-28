import type { Register, RegisteredAuth } from "../app/register";

type SetRoleBody<TApi> = TApi extends {
  setRole: (context: infer TContext) => unknown;
}
  ? TContext extends { body: { role: infer TRole } }
    ? TRole
    : never
  : never;

/**
 * The roles a Better Auth instance knows: the admin plugin's own `roles`, or
 * its `"admin" | "user"`. Without that plugin, the type of the application's
 * own `role` field, and `never` when users have none.
 */
export type RolesOf<TAuth> = TAuth extends { api: infer TApi }
  ? "setRole" extends keyof TApi
    ? Exclude<SetRoleBody<TApi>, readonly unknown[]>
    : TAuth extends {
          $Infer: { Session: { user: { role?: infer TRole } } };
        }
      ? Extract<
          TRole extends ReadonlyArray<infer TItem> ? TItem : TRole,
          string
        >
      : never
  : never;

/** A role of the application's registered `auth`, or any string without one. */
export type UserRole = "auth" extends keyof Register
  ? RolesOf<RegisteredAuth>
  : string;

/** One role, or a list of which any one is enough. */
export type RoleRequirement = UserRole | readonly UserRole[];

/**
 * Whether a user has the role, or any one of a list. For a user from anywhere,
 * such as one looked up by the token a request carries instead of a session.
 * Works in the browser too, where it only decides what to show: use
 * `requireRole` or `roleGuard` for what must be refused.
 *
 * @example
 * const user = useSession();
 * return hasRole(user, "admin") && <AdminLink />;
 */
export function hasRole(
  user: object | null | undefined,
  role: RoleRequirement,
): boolean {
  if (!user || !("role" in user)) return false;
  const held = rolesFrom(user.role);
  const wanted: readonly string[] = typeof role === "string" ? [role] : role;
  return wanted.some((name) => held.includes(name));
}

// The admin plugin keeps several roles in one string, separated by commas. An
// application's own field may be a list instead.
function rolesFrom(value: unknown): unknown[] {
  if (typeof value === "string") {
    return value
      .split(",")
      .map((name) => name.trim())
      .filter(Boolean);
  }
  return Array.isArray(value) ? value : [];
}
