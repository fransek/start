import { signOut as requestSignOut } from "@fransek/start/auth";
import { AppError } from "@fransek/start/error";
import { Result } from "evercatch";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { headerStore, signOut } from "./store";

// The layer below the store: the auth client.
vi.mock("@fransek/start/auth", () => ({ signOut: vi.fn() }));

beforeEach(() => {
  vi.clearAllMocks();
});

// Global, so state left in it would reach the next test.
afterEach(() => headerStore.reset());

type SignOutResult = Awaited<ReturnType<typeof requestSignOut>>;

const signedOut: SignOutResult = Result.ok({
  success: true,
  url: undefined,
  redirect: undefined,
});

describe("signOut", () => {
  it("is pending while the request is in flight", async () => {
    let resolve!: (result: SignOutResult) => void;
    vi.mocked(requestSignOut).mockReturnValue(
      new Promise((res) => {
        resolve = res;
      }),
    );

    const signingOut = signOut();
    expect(headerStore.get().signingOut).toBe(true);

    resolve(signedOut);
    expect(await signingOut).toBeNull();
    expect(headerStore.get().signingOut).toBe(false);
  });

  it("resolves to the failure", async () => {
    const failure = new AppError("Request failed", AppError.Type.NETWORK);
    vi.mocked(requestSignOut).mockResolvedValue(Result.err(failure));

    expect(await signOut()).toBe(failure);
    expect(headerStore.get().signingOut).toBe(false);
  });
});
