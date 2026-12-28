import { Result } from "evercatch";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { errorHandler } from "../error/handlers";
import { getRequestContext } from "../request/context";
import { fakeRequestContext } from "../request/testing";
import type { RoleRequirement } from "./role";
import { roleGuard } from "./role-guard";

vi.mock("../request/context", () => ({ getRequestContext: vi.fn() }));

function sessionOf(role: string | null) {
  return () =>
    Promise.resolve(
      Result.ok(
        role && ({ user: { id: "u1", role }, session: { id: "s1" } } as never),
      ),
    );
}

/** The role in the cookie cache, and the one in the session store. */
function signIn(cached: string | null, stored = cached) {
  vi.mocked(getRequestContext).mockReturnValue(
    fakeRequestContext({
      session: sessionOf(cached) as never,
      freshSession: sessionOf(stored) as never,
    }),
  );
}

const handler = vi.fn();

function get(path = "/", role: RoleRequirement = "admin") {
  return new Hono()
    .onError(errorHandler)
    .use(roleGuard(role))
    .get("/", (c) => {
      handler();
      return c.json({ secret: true });
    })
    .get("/cached", () => {
      return new Response("ok", { headers: { "Cache-Control": "max-age=5" } });
    })
    .get("/broken", () => {
      throw new Error("broken");
    })
    .request(path);
}

beforeEach(() => {
  handler.mockClear();
});

describe("roleGuard", () => {
  it("lets the role through, uncached", async () => {
    signIn("admin");
    const res = await get();

    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
  });

  it.each([
    ["a signed-out visitor", null, 401, "AUTH"],
    ["a user without the role", "user", 403, "FORBIDDEN"],
  ])("refuses %s", async (_, role, status, type) => {
    signIn(role);
    const res = await get();

    expect(res.status).toBe(status);
    expect(await res.json()).toMatchObject({ type });
    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
    expect(handler).not.toHaveBeenCalled();
  });

  it("goes by the stored role, not the cached one", async () => {
    signIn("admin", "user");
    expect((await get()).status).toBe(403);

    signIn("user", "admin");
    expect((await get()).status).toBe(200);
  });

  it("accepts any role of a list", async () => {
    signIn("editor");

    expect((await get("/", ["admin", "editor"])).status).toBe(200);
  });

  it("keeps a handler's own Cache-Control", async () => {
    signIn("admin");
    const res = await get("/cached");

    expect(res.headers.get("Cache-Control")).toBe("max-age=5");
  });

  it("does not let a failure behind it be cached", async () => {
    signIn("admin");
    const res = await get("/broken");

    expect(res.status).toBe(500);
    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
  });
});
