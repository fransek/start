// @vitest-environment happy-dom
import { usePostHog } from "@posthog/react/slim";
import { act, cleanup, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { posthog, calls, env } = vi.hoisted(() => {
  const seen: unknown[][] = [];
  const method =
    (name: string) =>
    (...args: unknown[]) =>
      void seen.push([name, ...args]);
  const key: { VITE_POSTHOG_KEY?: string } = { VITE_POSTHOG_KEY: "phc_test" };
  return {
    calls: seen,
    env: key,
    posthog: {
      init: method("init"),
      capture: method("capture"),
      identify: method("identify"),
      reset: method("reset"),
      opt_in_capturing: method("opt_in_capturing"),
      onFeatureFlags: vi.fn(),
    },
  };
});

vi.mock("posthog-js", () => ({ default: posthog }));
vi.mock("../env/client", () => ({ clientEnv: env }));
// Stubbed for every other test, in `vitest.setup.ts`.
vi.unmock("./utils");
// Uncompiled, it prefers the server's half; this is the browser.
vi.mock("@tanstack/react-start", () => ({
  createIsomorphicFn: () => ({
    server: () => ({ client: (fn: unknown) => fn }),
    client: (fn: object) => Object.assign(fn, { server: () => fn }),
  }),
}));
const getClientUser = vi.hoisted(() => vi.fn());
vi.mock("../app/features", () => ({ getClientUser }));
// Only the server's half of `utils` uses it, and it needs the server's env.
vi.mock("./client", () => ({ phServerClient: {} }));

const names = () => calls.map(([name]) => name);

/** A fresh copy of the modules, whose SDK has not been loaded. */
async function load() {
  vi.resetModules();
  const { default: PostHogProvider } = await import("./provider");
  const { pendingClient } = await import("./pending-client");
  const utils = await import("./utils");
  return { PostHogProvider, pendingClient, ...utils };
}

const settle = () => act(() => vi.dynamicImportSettled());

beforeEach(() => {
  calls.length = 0;
  env.VITE_POSTHOG_KEY = "phc_test";
  posthog.onFeatureFlags.mockReset();
  getClientUser.mockReset().mockResolvedValue(null);
});
afterEach(cleanup);

describe("PostHogProvider", () => {
  it("starts PostHog once mounted, not when imported or server-rendered", async () => {
    const { PostHogProvider } = await load();
    renderToString(<PostHogProvider>page</PostHogProvider>);
    await vi.dynamicImportSettled();
    expect(calls).toEqual([]);

    render(<PostHogProvider>page</PostHogProvider>);
    await settle();

    expect(calls).toEqual([["init", "phc_test", expect.anything()]]);
  });

  it("hands the hooks PostHog itself once loaded, without remounting the page", async () => {
    const { PostHogProvider, pendingClient } = await load();
    const seen = new Set<unknown>();
    function Page() {
      seen.add(usePostHog());
      return <input aria-label="field" />;
    }

    render(
      <PostHogProvider>
        <Page />
      </PostHogProvider>,
    );
    const field = screen.getByLabelText("field");
    await settle();

    expect([...seen]).toEqual([pendingClient, posthog]);
    expect(screen.getByLabelText("field")).toBe(field);
  });

  it("identifies a visitor who is already signed in", async () => {
    getClientUser.mockResolvedValue({
      id: "user-1",
      email: "ada@example.com",
      name: "Ada",
    });
    const { PostHogProvider } = await load();

    render(<PostHogProvider>page</PostHogProvider>);
    await settle();

    expect(calls).toContainEqual([
      "identify",
      "user-1",
      { email: "ada@example.com", name: "Ada" },
    ]);
  });

  it("never loads PostHog without a key", async () => {
    env.VITE_POSTHOG_KEY = undefined;
    const { PostHogProvider, identifyUser, pendingClient } = await load();

    render(<PostHogProvider>page</PostHogProvider>);
    identifyUser("user-1");
    pendingClient.capture("early");
    await settle();

    expect(calls).toEqual([]);
  });
});

describe("before PostHog has loaded", () => {
  it("holds calls and makes them in order, after it has started", async () => {
    const { pendingClient, identifyUser, setAnalyticsConsent, resetIdentity } =
      await load();

    setAnalyticsConsent(true);
    identifyUser("user-1", { name: "Ada" });
    pendingClient.capture("early", { a: 1 });
    resetIdentity();
    expect(calls).toEqual([]);
    await settle();

    expect(names()).toEqual([
      "init",
      "opt_in_capturing",
      "identify",
      "capture",
      "reset",
    ]);
    expect(calls).toContainEqual(["identify", "user-1", { name: "Ada" }]);
    expect(calls).toContainEqual(["capture", "early", { a: 1 }]);
  });

  it("answers a read at once, and does not pass it on", async () => {
    const { pendingClient } = await load();

    expect(pendingClient.get_distinct_id()).toBeUndefined();
    expect(pendingClient.isFeatureEnabled("flag")).toBeUndefined();
    await settle();

    expect(calls).toEqual([]);
  });

  it("subscribes once loaded, unless unsubscribed by then", async () => {
    const unsubscribe = vi.fn();
    posthog.onFeatureFlags.mockReturnValue(unsubscribe);
    const { pendingClient } = await load();
    const kept = vi.fn();

    pendingClient.onFeatureFlags(vi.fn())();
    const stop = pendingClient.onFeatureFlags(kept);
    await settle();

    expect(posthog.onFeatureFlags).toHaveBeenCalledExactlyOnceWith(kept);
    stop();
    expect(unsubscribe).toHaveBeenCalledOnce();
  });
});
