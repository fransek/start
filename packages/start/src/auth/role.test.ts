import { describe, expect, it } from "vitest";
import { hasRole } from "./role";

describe("hasRole", () => {
  it("matches one role, or any one of a list", () => {
    const editor = { role: "editor" };

    expect(hasRole(editor, "editor")).toBe(true);
    expect(hasRole(editor, "admin")).toBe(false);
    expect(hasRole(editor, ["admin", "editor"])).toBe(true);
    expect(hasRole(editor, [])).toBe(false);
  });

  it("reads several roles from one user, as a string or a list", () => {
    expect(hasRole({ role: "user,admin" }, "admin")).toBe(true);
    expect(hasRole({ role: ["user", "admin"] }, "admin")).toBe(true);
  });

  it("does not match part of a role's name", () => {
    expect(hasRole({ role: "superadmin" }, "admin")).toBe(false);
  });

  it("is false without a user or a role", () => {
    expect(hasRole(null, "admin")).toBe(false);
    expect(hasRole({}, "admin")).toBe(false);
    expect(hasRole({ role: null }, "admin")).toBe(false);
    expect(hasRole({ role: "" }, "")).toBe(false);
  });
});
