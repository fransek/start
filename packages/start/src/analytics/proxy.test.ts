import { beforeEach, describe, expect, it, vi } from "vitest";
import config from "../app/config";
import { enabledFeatures } from "../app/enabled-features";
import type * as proxyModule from "./proxy";
import type * as proxyPathModule from "./proxy-path";

const env = vi.hoisted(
  (): { VITE_POSTHOG_KEY?: string; VITE_POSTHOG_HOST?: string } => ({}),
);
vi.mock("../env/client", () => ({ clientEnv: env }));

const APP = "https://app.test";

let proxyAnalytics: typeof proxyModule.proxyAnalytics;
let paths: typeof proxyPathModule;

/** Loads the proxy anew: how it is set up is settled on import. */
async function load() {
  vi.resetModules();
  vi.doMock("../app/config", () => ({ default: config }));
  vi.doMock("../app/enabled-features", () => ({ enabledFeatures }));
  ({ proxyAnalytics } = await import("./proxy"));
  paths = await import("./proxy-path");
}

/** The URL the browser requests for one of PostHog's. */
const proxied = (path: string, proxyPath = "/api/relay") =>
  paths.encodeProxyUrl(new URL(APP + proxyPath + path), proxyPath).href;

const upstream = vi.fn<typeof fetch>();

/** What was sent to PostHog. */
function sent() {
  const [url, init] = upstream.mock.calls[0];
  return { url: String(url), init, headers: new Headers(init?.headers) };
}

beforeEach(async () => {
  env.VITE_POSTHOG_KEY = "phc_test";
  env.VITE_POSTHOG_HOST = undefined;
  config.analytics = undefined;
  enabledFeatures.analytics = true;
  upstream
    .mockReset()
    .mockImplementation(() => Promise.resolve(Response.json({ status: "Ok" })));
  vi.spyOn(globalThis, "fetch").mockImplementation(upstream);
  await load();
});

describe("proxyAnalytics", () => {
  it.each([
    ["/i/v0/e/?ip=0&ver=1", "https://us.i.posthog.com/i/v0/e/?ip=0&ver=1"],
    ["/flags/?v=2", "https://us.i.posthog.com/flags/?v=2"],
    [
      "/static/surveys.js?v=1",
      "https://us-assets.i.posthog.com/static/surveys.js?v=1",
    ],
    [
      "/array/phc_test/config.js",
      "https://us-assets.i.posthog.com/array/phc_test/config.js",
    ],
  ])("sends %s to the host that serves it", async (path, expected) => {
    await proxyAnalytics(new Request(proxied(path)));

    expect(sent().url).toBe(expected);
  });

  it("says nothing of PostHog in the URL the browser requests", () => {
    const { pathname, search } = new URL(proxied("/i/v0/e/?ip=0"));

    expect(pathname).toMatch(/^\/api\/relay\/[\w-]+$/);
    expect(search).toBe("?ip=0");
  });

  it("stays in the project's region", async () => {
    env.VITE_POSTHOG_HOST = "https://eu.i.posthog.com";
    await load();

    await proxyAnalytics(new Request(proxied("/flags/")));

    expect(sent().url).toBe("https://eu.i.posthog.com/flags/");
    expect(paths.analyticsProxy?.uiHost).toBe("https://eu.posthog.com");
  });

  it("passes on the body and what PostHog needs, but nothing of the app's", async () => {
    const body = new Uint8Array([31, 139, 0, 255]);

    await proxyAnalytics(
      new Request(proxied("/i/v0/e/"), {
        method: "POST",
        body,
        headers: {
          authorization: "Bearer the-apps-own",
          "content-encoding": "gzip",
          "content-type": "text/plain",
          cookie: "session=secret",
          "posthog-attempt": "1",
          referer: `${APP}/reset-password?token=secret`,
          "x-forwarded-for": "203.0.113.7",
          "x-vercel-oidc-token": "secret",
        },
      }),
    );

    const { init, headers } = sent();
    expect(init?.method).toBe("POST");
    expect(
      new Uint8Array(await new Response(init?.body).arrayBuffer()),
    ).toEqual(body);
    expect(Object.fromEntries(headers)).toEqual({
      "content-encoding": "gzip",
      "content-type": "text/plain",
      "posthog-attempt": "1",
      "x-forwarded-for": "203.0.113.7",
    });
  });

  it("passes on an authorization that holds the project's key", async () => {
    await proxyAnalytics(
      new Request(proxied("/i/v1/events"), {
        headers: { authorization: "Bearer phc_test" },
      }),
    );

    expect(sent().headers.get("authorization")).toBe("Bearer phc_test");
  });

  it("returns PostHog's answer without its cookies or stale encoding", async () => {
    upstream.mockResolvedValue(
      new Response("slow down", {
        status: 429,
        headers: {
          "content-encoding": "gzip",
          "retry-after": "5",
          "set-cookie": "a=1",
        },
      }),
    );

    const response = await proxyAnalytics(new Request(proxied("/i/v0/e/")));

    expect(response?.status).toBe(429);
    expect(await response?.text()).toBe("slow down");
    expect(response?.headers.get("retry-after")).toBe("5");
    expect(response?.headers.has("content-encoding")).toBe(false);
    expect(response?.headers.has("set-cookie")).toBe(false);
  });

  it("answers 502 when PostHog cannot be reached", async () => {
    upstream.mockRejectedValue(new TypeError("fetch failed"));

    const response = await proxyAnalytics(new Request(proxied("/flags/")));

    expect(response?.status).toBe(502);
  });

  it("reaches no host but PostHog's", async () => {
    await proxyAnalytics(new Request(proxied("//evil.test/x")));

    expect(new URL(sent().url).host).toBe("us.i.posthog.com");
  });

  it.each(["/", "/api/todos", "/api/relay", "/api/relay/", "/api/relay/e/"])(
    "leaves %s to the app",
    (path) => {
      expect(proxyAnalytics(new Request(APP + path))).toBeUndefined();
      expect(upstream).not.toHaveBeenCalled();
    },
  );

  it("uses the path the config names", async () => {
    config.analytics = { proxy: "/hello/" };
    await load();

    await proxyAnalytics(new Request(proxied("/flags/", "/hello")));

    expect(sent().url).toBe("https://us.i.posthog.com/flags/");
  });

  it.each([
    ["the config turns it off", () => (config.analytics = { proxy: false })],
    ["analytics is off", () => (enabledFeatures.analytics = false)],
    ["there is no key", () => (env.VITE_POSTHOG_KEY = undefined)],
    [
      "PostHog is not on PostHog Cloud",
      () => (env.VITE_POSTHOG_HOST = "https://e.app.test"),
    ],
  ])("does nothing when %s", async (_, change) => {
    const url = proxied("/flags/");
    change();
    await load();

    expect(proxyAnalytics(new Request(url))).toBeUndefined();
  });
});
