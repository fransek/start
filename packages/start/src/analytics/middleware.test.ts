import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createInProcessFetch } from "../api/in-process";
import { analyticsMiddleware, createAnalyticsMiddleware } from "./middleware";

vi.mock("./client", () => ({
  phServerClient: { captureImmediate: vi.fn(() => Promise.resolve()) },
}));
vi.mock("./distinct-id", () => ({ getDistinctId: vi.fn(() => "visitor") }));
vi.mock("../api/utils", () => ({ getRequestId: vi.fn(() => "request") }));
vi.mock("@vercel/functions", () => ({ waitUntil: vi.fn() }));

const { phServerClient } = await import("./client");
const mockedCapture = vi.mocked(phServerClient.captureImmediate);

const TOKEN = "SECRETRESETTOKEN123";

// Mounted as `src/server/app.ts` mounts it, with Better Auth's catch-all
// standing in for the real handler.
const app = new Hono()
  .basePath("/api")
  .use(analyticsMiddleware)
  .get("/auth/*", (c) => c.redirect(`/reset-password?token=${TOKEN}`))
  .use("/users/*", async (c, next) => {
    if (c.req.query("blocked")) return c.json({}, 403);
    await next();
  })
  .get("/users/me", (c) => c.json({}))
  .get("/users/:username", (c) => c.json({}))
  .all("/webhook", (c) => c.json({}));

function capturedProperties() {
  expect(mockedCapture).toHaveBeenCalledTimes(1);
  return mockedCapture.mock.calls[0][0].properties ?? {};
}

beforeEach(() => {
  mockedCapture.mockClear();
});

describe("analyticsMiddleware", () => {
  it("records nothing of a call made in-process during SSR", async () => {
    const page = new Request("http://localhost/");
    const fetchApi = createInProcessFetch(app.fetch, () => page);

    const res = await fetchApi("/api/users/john.doe");

    expect(res.status).toBe(200);
    expect(mockedCapture).not.toHaveBeenCalled();
  });

  it("records nothing of a password-reset link's token", async () => {
    await app.request(
      `/api/auth/reset-password/${TOKEN}?callbackURL=%2Freset-password`,
    );

    expect(JSON.stringify(capturedProperties())).not.toContain(TOKEN);
  });

  it("records nothing of an email-verification link's token", async () => {
    await app.request(`/api/auth/verify-email?token=${TOKEN}&callbackURL=%2F`);

    expect(JSON.stringify(capturedProperties())).not.toContain(TOKEN);
  });

  it("records an auth request by its route", async () => {
    await app.request(`/api/auth/reset-password/${TOKEN}`);

    expect(capturedProperties()).toMatchObject({
      path: "/api/auth/*",
      url: "http://localhost/api/auth/*",
      endpoint: "GET /api/auth/*",
    });
  });

  it("records any other request's path, and its query masked", async () => {
    await app.request("/api/users/john.doe?q=private");

    const properties = capturedProperties();
    expect(properties).toMatchObject({
      path: "/api/users/john.doe",
      url: "http://localhost/api/users/john.doe?q=<MASKED>",
      route: "/api/users/:username",
      status: 200,
    });
    expect(JSON.stringify(properties)).not.toContain("private");
  });

  it("names the route that answered, not a later one that also matches", async () => {
    await app.request("/api/users/me");

    expect(capturedProperties().route).toBe("/api/users/me");
  });

  it("names the route a middleware kept from running", async () => {
    await app.request("/api/users/john.doe?blocked=1");

    expect(capturedProperties()).toMatchObject({
      route: "/api/users/:username",
      status: 403,
    });
  });

  it("names a route for every method", async () => {
    await app.request("/api/webhook", { method: "POST" });

    expect(capturedProperties().route).toBe("/api/webhook");
  });

  it("names the middleware's own route for a path nothing handles", async () => {
    await app.request("/api/nowhere");

    expect(capturedProperties()).toMatchObject({
      route: "/api/*",
      status: 404,
    });
  });
});

describe("createAnalyticsMiddleware", () => {
  const skipping = new Hono()
    .basePath("/api")
    .use(
      createAnalyticsMiddleware({
        skip: (c) => c.req.method === "POST" && c.req.path === "/api/votes",
      }),
    )
    .get("/votes", (c) => c.json({}))
    .post("/votes", (c) => c.json({}, 201));

  it("records nothing of a skipped request, which is still handled", async () => {
    const res = await skipping.request("/api/votes", { method: "POST" });

    expect(res.status).toBe(201);
    expect(res.headers.get("x-request-id")).toBe("request");
    expect(mockedCapture).not.toHaveBeenCalled();
  });

  it("records the requests `skip` does not match", async () => {
    await skipping.request("/api/votes");

    expect(capturedProperties().endpoint).toBe("GET /api/votes");
  });
});
