import { describe, expect, it, vi } from "vitest";
import { redirectSignedIn, requireSignedIn } from "./guard";

const user = { id: "u1", name: "Ada", email: "ada@example.com" };
const location = { href: "/en/account?tab=2" };

describe("requireSignedIn", () => {
  it("returns the signed-in user", () => {
    const signIn = vi.fn();

    expect(
      requireSignedIn({ context: { session: user }, location }, { signIn }),
    ).toEqual({ session: user });
    expect(signIn).not.toHaveBeenCalled();
  });

  it("throws what signIn builds from the page asked for", () => {
    const redirect = { to: "/sign-in" };

    expect(() =>
      requireSignedIn(
        { context: { session: null }, location },
        { signIn: (returnTo) => ({ ...redirect, returnTo }) },
      ),
    ).toThrow(expect.objectContaining({ returnTo: "/en/account?tab=2" }));
  });

  it("fails loudly when the root route is not the package's", () => {
    expect(() =>
      requireSignedIn({ context: {}, location }, { signIn: vi.fn() }),
    ).toThrow(/createRootRoute/);
  });
});

describe("requireSignedIn with a role", () => {
  const admin = { ...user, role: "admin" };
  const signIn = () => ({ to: "/sign-in" });
  const open = (session: object | null, options: object = {}) =>
    requireSignedIn(
      { context: { session }, location },
      { signIn, role: "admin", ...options },
    );

  it("returns a user with the role", () => {
    expect(open(admin)).toEqual({ session: admin });
  });

  it("still sends a signed-out visitor to sign in", () => {
    expect(() => open(null)).toThrow(
      expect.objectContaining({ to: "/sign-in" }),
    );
  });

  it("answers a user without the role with the not-found page", () => {
    expect(() => open(user)).toThrow(
      expect.objectContaining({ isNotFound: true }),
    );
  });

  it("throws what forbidden builds instead, when given", () => {
    expect(() =>
      open(user, {
        forbidden: (session: typeof user) => ({ for: session.id }),
      }),
    ).toThrow(expect.objectContaining({ for: "u1" }));
  });
});

describe("redirectSignedIn", () => {
  it("lets a signed-out visitor through", () => {
    const home = vi.fn();

    expect(
      redirectSignedIn({ context: { session: null } }, { home }),
    ).toBeUndefined();
    expect(home).not.toHaveBeenCalled();
  });

  it("throws what home builds for a signed-in visitor", () => {
    expect(() =>
      redirectSignedIn(
        { context: { session: user } },
        { home: (session) => ({ to: "/", name: session.name }) },
      ),
    ).toThrow(expect.objectContaining({ name: "Ada" }));
  });

  it("fails loudly when the root route is not the package's", () => {
    expect(() => redirectSignedIn({ context: {} }, { home: vi.fn() })).toThrow(
      /createRootRoute/,
    );
  });
});
