import type { BetterAuthOptions } from "better-auth";
import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { admin } from "better-auth/plugins";
import { createAccessControl } from "better-auth/plugins/access";
import {
  adminAc,
  defaultStatements,
  userAc,
} from "better-auth/plugins/admin/access";
import { describe, expect, it, vi } from "vitest";
import { grantAdmin } from "./grant-admin";

const EMAIL = "ada@example.com";

/** A real instance with one user, signed in when there is a session store. */
async function setUp({
  role = "user",
  verified = true,
  plugins = [admin()],
  stored = true,
}: {
  role?: string | null;
  verified?: boolean;
  plugins?: BetterAuthOptions["plugins"];
  stored?: boolean;
} = {}) {
  const store = new Map<string, string>();
  const storage = {
    get: vi.fn((key: string) => store.get(key) ?? null),
    set: (key: string, value: string) => void store.set(key, value),
    delete: (key: string) => void store.delete(key),
    // Part of the interface, for tokens and rate limits; not reached here.
    getAndDelete: () => null,
    increment: () => 1,
  };
  const auth = betterAuth({
    baseURL: "http://localhost:3000",
    secret: "a-secret-only-for-tests-0123456789",
    database: memoryAdapter({
      user: [],
      session: [],
      account: [],
      verification: [],
    }),
    secondaryStorage: stored ? storage : undefined,
    logger: { disabled: true },
    plugins,
  });
  const { internalAdapter } = await auth.$context;
  const user = await internalAdapter.createUser(
    { name: "Ada", email: EMAIL, emailVerified: verified, role },
    { method: "admin" },
  );
  const { token } = await internalAdapter.createSession(user.id);

  return {
    auth,
    storage,
    userId: user.id,
    /** The role in the database. */
    role: async () =>
      ((await internalAdapter.findUserById(user.id)) as { role?: string }).role,
    /** The role in the session's copy of the user. */
    sessionRole: () =>
      (JSON.parse(store.get(token)!) as { user: { role?: string } }).user.role,
  };
}

describe("grantAdmin", () => {
  it("makes a user an admin, in the database and in their sessions", async () => {
    const { auth, role, sessionRole } = await setUp();
    expect(sessionRole()).toBe("user");

    const message = await grantAdmin(auth, { email: "Ada@Example.com" });

    expect(message).toBe("ada@example.com is now an admin (role: user,admin).");
    await expect(role()).resolves.toBe("user,admin");
    expect(sessionRole()).toBe("user,admin");
  });

  it("takes the role away and keeps the user's others", async () => {
    const { auth, role, sessionRole } = await setUp({ role: "editor,admin" });

    await grantAdmin(auth, { email: EMAIL, revoke: true });

    await expect(role()).resolves.toBe("editor");
    expect(sessionRole()).toBe("editor");
  });

  it("leaves the default role to a user who was only an admin", async () => {
    const plugins = [admin({ defaultRole: "member" })];
    const { auth, role } = await setUp({ role: "admin", plugins });

    await grantAdmin(auth, { email: EMAIL, revoke: true });

    await expect(role()).resolves.toBe("member");
  });

  it("refuses an unverified email unless told otherwise", async () => {
    const { auth, role } = await setUp({ verified: false });

    await expect(grantAdmin(auth, { email: EMAIL })).rejects.toThrow(
      /not verified.*--allow-unverified/,
    );
    await expect(role()).resolves.toBe("user");

    await grantAdmin(auth, { email: EMAIL, allowUnverified: true });
    await expect(role()).resolves.toBe("user,admin");
  });

  it("revokes from an unverified user", async () => {
    const { auth, role } = await setUp({ role: "admin", verified: false });

    await grantAdmin(auth, { email: EMAIL, revoke: true });

    await expect(role()).resolves.toBe("user");
  });

  it("does not repeat a role, but still updates the sessions", async () => {
    const { auth, role, storage } = await setUp({ role: "admin" });
    storage.get.mockClear();

    await expect(grantAdmin(auth, { email: EMAIL })).resolves.toBe(
      "ada@example.com is already an admin (role: admin).",
    );
    await expect(role()).resolves.toBe("admin");
    expect(storage.get).toHaveBeenCalled();
  });

  it("fails when the sessions could not be updated", async () => {
    const { auth, storage } = await setUp({ role: "admin" });
    storage.get.mockImplementation(() => {
      throw new Error("Redis is down");
    });

    await expect(
      grantAdmin(auth, { email: EMAIL, revoke: true }),
    ).rejects.toThrow(/is saved, but their signed-in sessions/);
  });

  it("uses the application's own admin roles", async () => {
    const ac = createAccessControl(defaultStatements);
    const roles = { owner: ac.newRole(adminAc.statements), user: userAc };
    const plugins = [admin({ ac, roles, adminRoles: ["owner"] })];
    const { auth, role } = await setUp({ plugins });

    await grantAdmin(auth, { email: EMAIL });
    await expect(role()).resolves.toBe("user,owner");
    await grantAdmin(auth, { email: EMAIL, revoke: true });
    await expect(role()).resolves.toBe("user");
  });

  it("says so when adminUserIds keeps a revoked user an admin", async () => {
    const adminUserIds: string[] = [];
    const plugins = [admin({ adminUserIds })];
    const { auth, userId } = await setUp({ role: "admin", plugins });
    adminUserIds.push(userId);

    await expect(
      grantAdmin(auth, { email: EMAIL, revoke: true }),
    ).resolves.toMatch(/adminUserIds lists this user/);
  });

  it("mentions Redis when there is no session store", async () => {
    const { auth, role } = await setUp({ stored: false });

    await expect(grantAdmin(auth, { email: EMAIL })).resolves.toMatch(
      /Redis is not configured here/,
    );
    await expect(role()).resolves.toBe("user,admin");
  });

  it("explains a missing user and a missing plugin", async () => {
    const { auth } = await setUp();
    const { auth: plain } = await setUp({ plugins: [] });

    await expect(
      grantAdmin(auth, { email: "bob@example.com" }),
    ).rejects.toThrow("No user has the email bob@example.com.");
    await expect(grantAdmin(plain, { email: EMAIL })).rejects.toThrow(
      /no admin plugin/,
    );
  });
});
