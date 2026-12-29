// @vitest-environment happy-dom
import { useRouter } from "@tanstack/react-router";
import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { identifyUser } from "../app/features";
import { clearPromiseCaches } from "../cache/cache";
import { forgetSession, getSession } from "./loader";
import { useReloadSession } from "./use-reload-session";

vi.mock("@tanstack/react-router", () => ({ useRouter: vi.fn() }));
vi.mock("../cache/cache", () => ({ clearPromiseCaches: vi.fn() }));
vi.mock("./loader", () => ({
  forgetSession: vi.fn(),
  getSession: vi.fn(),
}));

const calls: string[] = [];
const router = {
  clearCache: vi.fn(() => void calls.push("clearCache")),
  navigate: vi.fn(async () => void calls.push("navigate")),
  invalidate: vi.fn(async () => void calls.push("invalidate")),
};

beforeEach(() => {
  calls.length = 0;
  vi.clearAllMocks();
  vi.mocked(clearPromiseCaches).mockImplementation(
    () => void calls.push("clearPromiseCaches"),
  );
  vi.mocked(forgetSession).mockImplementation(
    () => void calls.push("forgetSession"),
  );
  vi.mocked(getSession).mockResolvedValue(null);
  vi.mocked(useRouter).mockReturnValue(
    router as unknown as ReturnType<typeof useRouter>,
  );
});

describe("useReloadSession", () => {
  it("empties both caches before reloading the session", async () => {
    const { result } = renderHook(() => useReloadSession());

    await result.current();

    expect(calls).toEqual([
      "clearPromiseCaches",
      "forgetSession",
      "clearCache",
      "invalidate",
    ]);
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it("navigates after emptying the caches and before reloading", async () => {
    const { result } = renderHook(() => useReloadSession());
    const location = { to: "/$locale", params: { locale: "en" } } as const;

    await result.current(location);

    expect(calls).toEqual([
      "clearPromiseCaches",
      "forgetSession",
      "clearCache",
      "navigate",
      "invalidate",
    ]);
    expect(router.navigate).toHaveBeenCalledWith(location);
  });

  it("identifies the user who is signed in after the change", async () => {
    vi.mocked(getSession).mockImplementation(async () => {
      calls.push("getSession");
      return {
        id: "user-1",
        email: "ada@example.com",
        name: "Ada",
      };
    });
    const { result } = renderHook(() => useReloadSession());

    await result.current();

    expect(calls.indexOf("getSession")).toBeGreaterThan(
      calls.indexOf("forgetSession"),
    );
    expect(identifyUser).toHaveBeenCalledExactlyOnceWith("user-1", {
      email: "ada@example.com",
      name: "Ada",
    });
  });

  it("identifies nobody once signed out", async () => {
    const { result } = renderHook(() => useReloadSession());

    await result.current();

    expect(getSession).toHaveBeenCalled();
    expect(identifyUser).not.toHaveBeenCalled();
  });

  it("does not wait for the session to be identified", async () => {
    vi.mocked(getSession).mockReturnValue(new Promise(() => {}));
    const { result } = renderHook(() => useReloadSession());

    await expect(result.current()).resolves.toBeUndefined();
  });
});
