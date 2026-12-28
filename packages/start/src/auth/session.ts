import { Result, ResultAsync } from "evercatch";
import type { JSONParsed } from "hono/utils/types";
import { auth } from "../app/auth";
import type { RegisteredAuth } from "../app/register";
import { AppError } from "../error/error";
import { getRequestContext } from "../request/context";
import type { RoleRequirement } from "./role";
import { hasRole } from "./role";

type InferredSession = RegisteredAuth["$Infer"]["Session"];
type InferredUser = InferredSession["user"];

// The fields Better Auth itself gives every user, which `SessionUser` narrows
// to the few callers use, so a test or a fake session need not spell out
// timestamps nothing reads.
type CoreUserField =
  keyof StartAuthUser | "emailVerified" | "createdAt" | "updatedAt";
type StartAuthUser = {
  id: string;
  name: string;
  email: string;
  image?: string | null;
};

/**
 * The signed-in user, as every server-side caller needs them, with the fields
 * the application's auth plugins add (the admin plugin's `role`, say) once
 * its instance is registered as `auth`.
 */
export type SessionUser = StartAuthUser & Omit<InferredUser, CoreUserField>;

/**
 * `SessionUser` as `/api/session` sends it, and so as `getSession`,
 * `useSession`, the root route's context and the guards hold it, on the server
 * render as well as in the browser: JSON, so a plugin's `Date` fields (the
 * admin plugin's `banExpires`, say) are ISO strings. Only the server knows
 * which strings were `Date`s, and a user-typed field such as `name` can hold
 * one, so nothing guesses: parse the field where it is used.
 */
export type SerializedSessionUser = JSONParsed<SessionUser>;

/**
 * The signed-in user and their Better Auth session, with the fields the
 * application's plugins add to both (the admin plugin's
 * `session.impersonatedBy`, say).
 */
export type AuthSession = {
  user: SessionUser;
  session: InferredSession["session"];
};

/** How `getAuthSession`, `getUser` and `requireUser` read the session. */
export type SessionReadOptions = {
  /**
   * Read the session store rather than trust Better Auth's cookie cache, which
   * goes on vouching for a revoked session, or a role since taken away, for up
   * to `SESSION_COOKIE_CACHE_SECONDS`. Costs a lookup per request that asks,
   * so it is for what must not outlive a revocation, such as admin access.
   */
  fresh?: boolean;
};

/**
 * The session behind a request's cookies, or `null` for a signed-out visitor.
 *
 * Derives the request context's `session` and, with `fresh`, its
 * `freshSession`; read them through `getAuthSession` or `getUser`.
 */
export async function sessionFromRequest(
  request: Request,
  { fresh = false }: SessionReadOptions = {},
) {
  const [error, session] = await ResultAsync.from(
    auth.api.getSession({
      headers: request.headers,
      query: { disableCookieCache: fresh },
    }),
    // A lookup that throws is the session store failing, not a caller without
    // one — a 401 here would tell a signed-in user to sign in again.
    (e) =>
      AppError.from(e, AppError.Type.TECHNICAL, {
        description: "Reading session",
      }),
  );
  if (error) return Result.err(error);
  return Result.ok((session as AuthSession | null | undefined) ?? null);
}

/**
 * The current request's user and Better Auth session, or `null`, for what
 * `getUser` leaves out: the session's own fields, such as when it expires or
 * whom an admin is impersonating. Server-only; the lookup is the one
 * `getUser` shares, and `fresh` works as it does there.
 */
export async function getAuthSession({
  fresh = false,
}: SessionReadOptions = {}) {
  const context = getRequestContext();
  if (!context) {
    return Result.err(
      new AppError(
        "No request to read a session from",
        AppError.Type.TECHNICAL,
        {
          description: "Reading session",
        },
      ),
    );
  }
  return await (fresh ? context.freshSession() : context.session());
}

/**
 * The signed-in user of the current request, or `null`. Server-only, and
 * shared because a module may not import another: the services of different
 * modules, and the root route, all answer "who is asking?" the same
 * way.
 *
 * A missing session is `null` rather than a failure — a signed-out visitor is
 * an expected caller for anything readable. Use `requireUser` where it is not.
 *
 * The lookup is the request context's, so it runs once however many loaders
 * and services ask during one request. It may be answered from the cookie
 * cache; `getUser({ fresh: true })` reads the session store instead, also once
 * per request.
 */
export async function getUser(options?: SessionReadOptions) {
  const [error, session] = await getAuthSession(options);
  if (error) return Result.err(error);
  return Result.ok(session?.user ?? null);
}

/**
 * `getUser`, but a request without a session is an `AUTH` failure — a 401 once
 * the controller serializes it, and the error a loader hands its module.
 *
 * @example
 * // Admin access must end when the role is taken away, not minutes later.
 * const [error, user] = await requireUser({ fresh: true });
 */
export async function requireUser(options?: SessionReadOptions) {
  const [error, user] = await getUser(options);
  if (error) return Result.err(error);
  if (!user) {
    return Result.err(
      new AppError("No session", AppError.Type.AUTH, {
        description: "Requiring a signed-in user",
      }),
    );
  }
  return Result.ok(user);
}

/**
 * `requireUser`, but a user without the role is a `FORBIDDEN` failure, a 403
 * once serialized. A list is met by any one of its roles. To refuse a whole
 * API route, use `roleGuard`.
 *
 * Always reads the session fresh, so a role taken away stops working on the
 * next request rather than when the cookie cache expires.
 *
 * @example
 * const [error, user] = await requireRole(["admin", "editor"]);
 * if (error) return Result.err(error);
 */
export async function requireRole(role: RoleRequirement) {
  const [error, user] = await requireUser({ fresh: true });
  if (error) return Result.err(error);
  if (!hasRole(user, role)) {
    return Result.err(
      new AppError("Missing role", AppError.Type.FORBIDDEN, {
        description: "Requiring a role",
        context: { userId: user.id, role },
      }),
    );
  }
  return Result.ok(user);
}
