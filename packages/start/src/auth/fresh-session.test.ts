import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getRequestContext } from "../request/context";
import { createRequestContext } from "../request/create";
import { getAuthSession, getUser, requireUser } from "./session";

// A real Better Auth on an in-memory store, since what is under test is which
// of its two answers, the cookie's or the store's, a read gets.
const { store, holder } = vi.hoisted(() => {
  const tables: Record<string, Array<Record<string, unknown>>> = {};
  const instance: { auth?: unknown } = {};
  return { store: tables, holder: instance };
});

vi.mock("../request/context", () => ({ getRequestContext: vi.fn() }));
vi.mock("../app/auth", () => ({
  get auth() {
    return holder.auth;
  },
}));

function createTestAuth() {
  Object.assign(store, {
    user: [],
    session: [],
    account: [],
    verification: [],
  });
  return betterAuth({
    baseURL: "http://localhost",
    secret: "a-secret-that-is-long-enough-for-tests",
    database: memoryAdapter(store),
    emailAndPassword: { enabled: true },
    user: { additionalFields: { role: { type: "string", input: false } } },
    session: { cookieCache: { enabled: true, maxAge: 300 } },
  });
}

/** Signs up an admin and answers the cookies their browser then holds. */
async function signInAdmin(auth: ReturnType<typeof createTestAuth>) {
  const { headers } = await auth.api.signUpEmail({
    body: { name: "Ada", email: "ada@example.com", password: "password-123" },
    returnHeaders: true,
  });
  store.user[0].role = "admin";
  const jar = cookies(headers);
  // Read once more, so that the cached copy holds the role as well.
  const read = await auth.api.getSession({
    headers: new Headers({ cookie: jar }),
    query: { disableCookieCache: true },
    returnHeaders: true,
  });
  return `${jar}; ${cookies(read.headers)}`;
}

function cookies(headers: Headers) {
  return headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0])
    .join("; ");
}

let cookie: string;

function nextRequest() {
  const request = new Request("http://localhost/admin", {
    headers: { cookie },
  });
  vi.mocked(getRequestContext).mockReturnValue(
    createRequestContext(request, { fetchApi: vi.fn() }),
  );
}

beforeEach(async () => {
  const auth = createTestAuth();
  holder.auth = auth;
  // The later of two cookies with one name is the browser's.
  const jar = new Map(
    (await signInAdmin(auth)).split("; ").map((pair) => {
      const at = pair.indexOf("=");
      return [pair.slice(0, at), pair.slice(at + 1)] as const;
    }),
  );
  cookie = [...jar].map(([name, value]) => `${name}=${value}`).join("; ");
  nextRequest();
});

describe("fresh sessions", () => {
  it("sees a revoked role on the next request", async () => {
    store.user[0].role = "user";
    nextRequest();

    const [, cached] = await requireUser();
    const [, fresh] = await requireUser({ fresh: true });

    expect(cached).toMatchObject({ role: "admin" });
    expect(fresh).toMatchObject({ role: "user" });
  });

  it("refuses a revoked session on the next request", async () => {
    store.session.length = 0;
    nextRequest();

    const [cachedError] = await requireUser();
    const [error] = await requireUser({ fresh: true });

    expect(cachedError).toBeNull();
    expect(error?.type).toBe("AUTH");
    expect(await getUser({ fresh: true })).toEqual([null, null]);
    expect(await getAuthSession({ fresh: true })).toEqual([null, null]);
  });
});
