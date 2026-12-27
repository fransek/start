import { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { captureAppError } from "../analytics/utils";
import type * as RequestContextModule from "../request/context";
import { fakeRequestContext } from "../request/testing";

let address: string | undefined;

// Loaded per test: the counts and the pause live in module state, and whether
// Redis is configured is decided at import time.
async function load(redis?: { eval: ReturnType<typeof vi.fn> }) {
  vi.resetModules();
  vi.doMock("../redis/redis", () => ({ redis }));
  vi.doMock("../request/context", async (importOriginal) => ({
    ...(await importOriginal<typeof RequestContextModule>()),
    getRequestContext: () =>
      fakeRequestContext({ clientAddress: () => address }),
  }));
  return import("./rate-limit");
}

beforeEach(() => {
  vi.useFakeTimers();
  address = "203.0.113.7";
});

afterEach(() => {
  vi.doUnmock("../redis/redis");
  vi.doUnmock("../request/context");
  vi.useRealTimers();
});

const options = { name: "test", limit: 2, window: 60 };
const allowed = { allowed: true, retryAfter: 0 };

describe("createRateLimiter in memory", () => {
  it("allows the limit in each window and says how long is left", async () => {
    const { createRateLimiter } = await load();
    const limiter = createRateLimiter(options);

    expect(await limiter.take("a")).toEqual(allowed);
    vi.advanceTimersByTime(20_000);
    expect(await limiter.take("a")).toEqual(allowed);
    expect(await limiter.take("a")).toEqual({ allowed: false, retryAfter: 40 });

    vi.advanceTimersByTime(40_000);
    expect(await limiter.take("a")).toEqual(allowed);
  });

  it("counts each key and each name on its own", async () => {
    const { createRateLimiter } = await load();
    const limiter = createRateLimiter({ ...options, limit: 1 });
    const other = createRateLimiter({ ...options, limit: 1, name: "other" });

    expect(await limiter.take("a")).toEqual(allowed);
    expect(await limiter.take("b")).toEqual(allowed);
    expect(await other.take("a")).toEqual(allowed);
    expect((await limiter.take("a")).allowed).toBe(false);
  });

  it("frees a released slot, also after refusals", async () => {
    const { createRateLimiter } = await load();
    const limiter = createRateLimiter(options);
    await limiter.take("a");
    await limiter.take("a");
    await limiter.take("a");
    await limiter.take("a");

    await limiter.release("a");

    expect(await limiter.take("a")).toEqual(allowed);
    expect((await limiter.take("a")).allowed).toBe(false);
  });

  it("ignores a release with nothing taken", async () => {
    const { createRateLimiter } = await load();
    const limiter = createRateLimiter({ ...options, limit: 1 });
    await limiter.release("a");

    expect(await limiter.take("a")).toEqual(allowed);
    expect((await limiter.take("a")).allowed).toBe(false);
  });

  it.each([0, -1, 1.5, NaN])(
    "refuses a limit or window of %s",
    async (value) => {
      const { createRateLimiter } = await load();

      expect(() => createRateLimiter({ ...options, limit: value })).toThrow(
        TypeError,
      );
      expect(() => createRateLimiter({ ...options, window: value })).toThrow(
        TypeError,
      );
    },
  );
});

describe("createRateLimiter in Redis", () => {
  it("counts there", async () => {
    const run = vi.fn().mockResolvedValue([1, 0]);
    const { createRateLimiter } = await load({ eval: run });
    const limiter = createRateLimiter(options);

    expect(await limiter.take("a")).toEqual(allowed);
    expect(run).toHaveBeenCalledWith(
      expect.stringContaining("INCR"),
      ["rate-limit:test:a"],
      [2, 60],
    );

    run.mockResolvedValue([0, 12]);
    expect(await limiter.take("a")).toEqual({ allowed: false, retryAfter: 12 });
    run.mockResolvedValue([0, 0]);
    expect(await limiter.take("a")).toEqual({ allowed: false, retryAfter: 1 });
  });

  it("releases there", async () => {
    const run = vi.fn().mockResolvedValue(0);
    const { createRateLimiter } = await load({ eval: run });

    await createRateLimiter(options).release("a");

    expect(run).toHaveBeenCalledWith(
      expect.stringContaining("DECR"),
      ["rate-limit:test:a"],
      [],
    );
  });

  it("allows calls while Redis is down, reporting once per pause", async () => {
    const run = vi.fn().mockRejectedValue(new Error("Upstash is down"));
    const { createRateLimiter } = await load({ eval: run });
    const limiter = createRateLimiter(options);

    for (let i = 0; i < 5; i++) {
      expect(await limiter.take("a")).toEqual(allowed);
    }
    expect(run).toHaveBeenCalledTimes(1);
    expect(captureAppError).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(10_000);
    run.mockResolvedValue([0, 12]);
    expect((await limiter.take("a")).allowed).toBe(false);
  });

  it("allows a call Redis has not answered within a second", async () => {
    const run = vi.fn(() => new Promise(() => {}));
    const { createRateLimiter } = await load({ eval: run });

    const taken = createRateLimiter(options).take("a");
    await vi.advanceTimersByTimeAsync(1000);

    expect(await taken).toEqual(allowed);
  });
});

describe("rateLimit", () => {
  it("answers over the limit with a 429, Retry-After and an error id", async () => {
    const { rateLimit } = await load();
    const app = new Hono()
      .use(rateLimit({ ...options, limit: 1 }))
      .get("/", (c) => c.text("ok"));

    expect((await app.request("/")).status).toBe(200);
    const res = await app.request("/");

    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe("60");
    expect(res.headers.get("x-error-id")).toEqual(expect.any(String));
    expect(await res.json()).toMatchObject({ type: "RATE_LIMITED" });
  });

  it("counts by address, and together without one", async () => {
    const { rateLimit } = await load();
    const app = new Hono()
      .use(rateLimit({ ...options, limit: 1 }))
      .get("/", (c) => c.text("ok"));

    expect((await app.request("/")).status).toBe(200);
    address = "203.0.113.8";
    expect((await app.request("/")).status).toBe(200);
    address = undefined;
    expect((await app.request("/")).status).toBe(200);
    expect((await app.request("/")).status).toBe(429);
  });

  it("counts by `key`, and by address where it gives none", async () => {
    const { rateLimit } = await load();
    const app = new Hono()
      .use(rateLimit({ ...options, limit: 1, key: (c) => c.req.query("user") }))
      .get("/", (c) => c.text("ok"));

    expect((await app.request("/?user=a")).status).toBe(200);
    expect((await app.request("/?user=b")).status).toBe(200);
    expect((await app.request("/")).status).toBe(200);
    expect((await app.request("/?user=a")).status).toBe(429);
    expect((await app.request("/")).status).toBe(429);
  });

  it("does not count a call made in this process", async () => {
    const { rateLimit } = await load();
    const { createInProcessFetch } = await import("../api/in-process");
    const app = new Hono()
      .use(rateLimit({ ...options, limit: 1 }))
      .get("/", (c) => c.text("ok"));
    const fetchApi = createInProcessFetch(
      (request) => app.fetch(request),
      () => new Request("http://localhost/en"),
    );

    expect((await fetchApi("/")).status).toBe(200);
    expect((await fetchApi("/")).status).toBe(200);
    expect((await app.request("/")).status).toBe(200);
  });
});
