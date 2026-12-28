import type { MiddlewareHandler } from "hono";
import { response } from "../api/response";
import type { RoleRequirement } from "./role";
import { requireRole } from "./session";

/**
 * Hono middleware that lets only users with a role through, or with any one of
 * a list: 401 for a signed-out visitor, 403 for a user without the role. The
 * role is read fresh; see `requireRole`.
 *
 * Responses get `Cache-Control: private, no-store`, so nothing keeps a copy
 * that outlives the role. A handler that sets its own keeps it.
 *
 * @example
 * export const adminController = new Hono()
 *   .use(roleGuard("admin"))
 *   .get("/users", async (c) => response.json(c, await listUsers()));
 */
export function roleGuard(role: RoleRequirement): MiddlewareHandler {
  return async (c, next) => {
    const result = await requireRole(role);
    if (result[0]) {
      c.header("Cache-Control", "private, no-store");
      return response.json(c, result);
    }

    await next();
    if (!c.res.headers.has("Cache-Control")) {
      c.header("Cache-Control", "private, no-store");
    }
  };
}
