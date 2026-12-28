import type { AuthContext } from "better-auth";

/** The part of a Better Auth instance the command needs. */
interface AuthInstance {
  $context: Promise<
    Pick<AuthContext, "internalAdapter" | "options" | "secondaryStorage">
  >;
}

export interface GrantAdminOptions {
  email: string;
  /** Take the admin role away instead. */
  revoke?: boolean;
  /** Grant it to an address nobody has proven to own. */
  allowUnverified?: boolean;
}

const list = (value: string | readonly string[]) =>
  (typeof value === "string" ? value.split(",") : value)
    .map((item) => item.trim())
    .filter(Boolean);

/**
 * Gives a user the admin plugin's admin role, or takes it away, and answers
 * with what to tell whoever asked. What `fransek-start grant-admin` runs: the
 * plugin's own `setRole` needs an admin to call it, so it cannot make the
 * first one.
 *
 * Goes through the application's Better Auth instance rather than its tables,
 * so the copies of the user it keeps with sessions in secondary storage are
 * updated by the code that wrote them.
 */
export async function grantAdmin(
  auth: AuthInstance,
  { email, revoke = false, allowUnverified = false }: GrantAdminOptions,
): Promise<string> {
  const { internalAdapter, options, secondaryStorage } = await auth.$context;

  const plugin = options.plugins?.find(({ id }) => id === "admin");
  if (!plugin) {
    throw new Error(
      "The app's Better Auth instance has no admin plugin, so there is no admin role to change. Add admin() to the plugins in src/start.auth.ts.",
    );
  }
  const settings = (plugin.options ?? {}) as {
    adminRoles?: string | string[];
    adminUserIds?: string[];
    defaultRole?: string;
  };
  const adminRoles = list(settings.adminRoles ?? "admin");

  const found = await internalAdapter.findUserByEmail(email);
  if (!found) throw new Error(`No user has the email ${email}.`);
  const user = found.user as typeof found.user & { role?: string | null };

  if (!revoke && !user.emailVerified && !allowUnverified) {
    throw new Error(
      `${user.email} is not verified, and anyone can sign up with an address they do not own. Pass --allow-unverified if you know the account is theirs.`,
    );
  }

  const held = list(user.role ?? "");
  const isAdmin = held.some((role) => adminRoles.includes(role));
  const kept = held.filter((role) => !adminRoles.includes(role));
  // Added to the roles the user has, where the plugin's `setRole` replaces
  // them all.
  const next = revoke
    ? kept.join(",") || (settings.defaultRole ?? "user")
    : [...held, adminRoles[0]].join(",");
  const changes = revoke === isAdmin;

  const updated = changes
    ? await internalAdapter.updateUser(user.id, { role: next })
    : user;
  // `updateUser` has done this, but only logs a failure, which would leave a
  // revoked admin signed in as one. Also done when the role was right already,
  // since it may have been edited in the database directly.
  if (secondaryStorage) {
    try {
      await internalAdapter.refreshUserSessions(updated);
    } catch (cause) {
      throw new Error(
        `The role of ${user.email} is saved, but their signed-in sessions could not be updated and may keep the old one. Run the command again.`,
        { cause },
      );
    }
  }

  const lines = [
    changes
      ? `${user.email} is ${revoke ? "no longer" : "now"} an admin (role: ${next}).`
      : `${user.email} is ${revoke ? "not" : "already"} an admin (role: ${user.role || "none"}).`,
  ];
  if (revoke && settings.adminUserIds?.includes(user.id)) {
    lines.push(
      "The admin plugin's adminUserIds lists this user, so Better Auth still treats them as an admin. Remove the id there too.",
    );
  }
  if (!secondaryStorage) {
    lines.push(
      "Redis is not configured here. If the deployed app uses it, set its variables and run this again, or sessions keep the old role.",
    );
  }
  return lines.join("\n");
}
