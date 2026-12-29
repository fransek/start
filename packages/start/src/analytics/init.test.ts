import posthog from "posthog-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import config from "../app/config";
import { getClientUser } from "../app/features";
import { answerConsent, startPostHog } from "./init";

vi.mock("../env/client", () => ({
  clientEnv: { VITE_POSTHOG_KEY: "phc_test" },
}));
const deployment = vi.hoisted(() => ({ deploymentEnv: "production" }));
vi.mock("../env/deployment", () => deployment);
vi.mock("../app/config", () => ({ default: {} }));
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
  deployment.deploymentEnv = "production";
  config.analytics = { requireConsent: true };
  vi.stubGlobal("window", {});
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

describe("window.posthog", () => {
  it.each(["development", "preview"])("is set in %s", (env) => {
    deployment.deploymentEnv = env;
    answerConsent(true);

    expect(window).toHaveProperty("posthog", posthog);
  });

  it("is not set in production", () => {
    answerConsent(true);

    expect(window).not.toHaveProperty("posthog");
  });

  it("is not set before the visitor's answer", () => {
    deployment.deploymentEnv = "development";
    startPostHog();

    expect(window).not.toHaveProperty("posthog");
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
});
