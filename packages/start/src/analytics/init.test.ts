import posthog from "posthog-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import config from "../app/config";
import { getClientUser } from "../app/features";
import { answerConsent, startPostHog } from "./init";

vi.mock("../env/client", () => ({
  clientEnv: { VITE_POSTHOG_KEY: "phc_test" },
}));
vi.mock("../app/config", () => ({ default: {} }));
vi.mock("virtual:@fransek/start/enabled-features", () => ({
  analyticsProxy: { path: "/api/relay", uiHost: "https://us.posthog.com" },
}));
vi.mock("../app/features", () => ({ getClientUser: vi.fn() }));
vi.mock("posthog-js", () => ({
  default: {
    __loaded: false,
    init: vi.fn(),
    identify: vi.fn(),
    opt_in_capturing: vi.fn(),
    opt_out_capturing: vi.fn(),
    get_explicit_consent_status: vi.fn(),
  },
}));

const user = { id: "user-1", name: "Ada", email: "ada@example.com" };
let status: "granted" | "denied" | "pending";
let stored: Record<string, string>;

beforeEach(() => {
  status = "pending";
  stored = {};
  posthog.__loaded = false;
  config.analytics = { requireConsent: true };
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => stored[key] ?? null,
  });
  vi.mocked(getClientUser).mockResolvedValue(user);
  vi.mocked(posthog.init).mockImplementation((_key, options) => {
    posthog.__loaded = true;
    options?.loaded?.(posthog);
    return posthog;
  });
  vi.mocked(posthog.opt_in_capturing).mockImplementation(() => {
    status = "granted";
  });
  vi.mocked(posthog.opt_out_capturing).mockImplementation(() => {
    status = "denied";
  });
  vi.mocked(posthog.get_explicit_consent_status).mockImplementation(
    () => status,
  );
});

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

/** Lets the lookup of the signed-in user finish. */
const settle = () => new Promise((resolve) => setTimeout(resolve));

describe("startPostHog", () => {
  it("starts at once when no consent is required", async () => {
    config.analytics = undefined;
    startPostHog();
    await settle();

    expect(posthog.init).toHaveBeenCalledOnce();
    expect(posthog.identify).toHaveBeenCalledOnce();
  });

  it("waits for the visitor's answer", async () => {
    startPostHog();
    await settle();

    expect(posthog.init).not.toHaveBeenCalled();
    expect(getClientUser).not.toHaveBeenCalled();
  });

  it("waits when storage is blocked", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("SecurityError");
      },
    });
    startPostHog();

    expect(posthog.init).not.toHaveBeenCalled();
  });

  it.each(["0", "1"])("starts on an earlier answer of %s", (answer) => {
    stored["__ph_opt_in_out_phc_test"] = answer;
    startPostHog();

    expect(posthog.init).toHaveBeenCalledOnce();
  });

  it("does not identify a visitor who refused earlier", async () => {
    stored["__ph_opt_in_out_phc_test"] = "0";
    status = "denied";
    startPostHog();
    await settle();

    expect(posthog.init).toHaveBeenCalledOnce();
    expect(posthog.identify).not.toHaveBeenCalled();
  });
});

describe("the proxy", () => {
  it.each([
    ["/api/relay/i/v0/e/", "/api/relay/events"],
    ["/api/relay/e/", "/api/relay/events"],
    ["/api/relay/flags/", "/api/relay/flags/"],
  ])("sends %s to %s", (from, to) => {
    answerConsent(true);
    const options = vi.mocked(posthog.init).mock.calls[0]?.[1];
    const url = new URL(`https://app.test${from}?ip=0`);

    const rewritten = options?.rewriteRequestPath?.(url);

    expect(rewritten?.href).toBe(`https://app.test${to}?ip=0`);
  });
});

describe("answerConsent", () => {
  it("starts PostHog and identifies the user once accepted", async () => {
    answerConsent(true);
    await settle();

    expect(posthog.init).toHaveBeenCalledOnce();
    expect(posthog.opt_in_capturing).toHaveBeenCalledOnce();
    expect(posthog.identify).toHaveBeenCalledExactlyOnceWith("user-1", {
      email: "ada@example.com",
      name: "Ada",
    });
  });

  it("starts PostHog without identifying the user when refused", async () => {
    answerConsent(false);
    await settle();

    expect(posthog.init).toHaveBeenCalledOnce();
    expect(posthog.opt_out_capturing).toHaveBeenCalledOnce();
    expect(posthog.identify).not.toHaveBeenCalled();
  });

  it("identifies the user when a refusal turns into consent", async () => {
    answerConsent(false);
    await settle();
    answerConsent(true);
    await settle();

    expect(posthog.init).toHaveBeenCalledOnce();
    expect(posthog.identify).toHaveBeenCalledOnce();
  });

  it("does not identify the user again when passed an earlier answer", async () => {
    stored["__ph_opt_in_out_phc_test"] = "1";
    status = "granted";
    startPostHog();
    await settle();
    answerConsent(true);
    await settle();

    expect(getClientUser).toHaveBeenCalledOnce();
    expect(posthog.identify).toHaveBeenCalledOnce();
  });
});
