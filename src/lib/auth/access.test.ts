import { describe, expect, it } from "vitest";
import { decideAccess, safeCallbackUrl } from "@/lib/auth/access";
import { ROLE_VALUES, ROLES } from "@/lib/auth/roles";

describe("decideAccess", () => {
  it("sends signed-out users to sign-in with a callback URL", () => {
    expect(decideAccess("/dashboard", null)).toEqual({
      type: "redirect",
      to: "/sign-in?callbackUrl=%2Fdashboard",
      reason: "unauthenticated",
    });
  });

  it("protects /admin and its subpaths from signed-out users", () => {
    expect(decideAccess("/admin", null)).toMatchObject({
      type: "redirect",
      reason: "unauthenticated",
    });
    expect(decideAccess("/admin/users", null)).toMatchObject({
      type: "redirect",
      reason: "unauthenticated",
    });
  });

  it("blocks signed-in users without users:manage from /admin", () => {
    for (const role of [ROLES.GM, ROLES.SCOUT, ROLES.ANALYST, ROLES.COACH]) {
      expect(decideAccess("/admin/users", role), role).toEqual({
        type: "redirect",
        to: "/forbidden",
        reason: "forbidden",
      });
    }
  });

  it("lets admins into /admin", () => {
    expect(decideAccess("/admin/users", ROLES.ADMIN)).toEqual({ type: "allow" });
  });

  it("does not treat lookalike paths as /admin", () => {
    expect(decideAccess("/administrator", ROLES.SCOUT)).toEqual({ type: "allow" });
  });

  it("allows the sign-in page when signed out and bounces signed-in users home", () => {
    expect(decideAccess("/sign-in", null)).toEqual({ type: "allow" });
    expect(decideAccess("/sign-in", ROLES.SCOUT)).toMatchObject({
      type: "redirect",
      to: "/dashboard",
    });
  });

  it("opens big boards and watchlists to every role (editing is checked by the API)", () => {
    for (const role of ROLE_VALUES) {
      expect(decideAccess("/boards", role), role).toEqual({ type: "allow" });
      expect(decideAccess("/boards/abc", role), role).toEqual({ type: "allow" });
      expect(decideAccess("/watchlists/abc", role), role).toEqual({ type: "allow" });
    }
  });

  it("keeps report writing to roles that can create reports", () => {
    expect(decideAccess("/reports/new", ROLES.COACH)).toMatchObject({ to: "/forbidden" });
    expect(decideAccess("/reports/new", ROLES.SCOUT)).toEqual({ type: "allow" });
    // Every role can read (approved) reports.
    expect(decideAccess("/reports", ROLES.COACH)).toEqual({ type: "allow" });
    expect(decideAccess("/reports/abc", ROLES.COACH)).toEqual({ type: "allow" });
  });

  it("routes / to the dashboard or sign-in", () => {
    expect(decideAccess("/", ROLES.GM)).toMatchObject({ to: "/dashboard" });
    expect(decideAccess("/", null)).toMatchObject({ to: "/sign-in" });
  });
});

describe("safeCallbackUrl", () => {
  it("keeps same-site relative paths", () => {
    expect(safeCallbackUrl("/admin/users")).toBe("/admin/users");
  });

  it.each([
    ["absolute URL", "https://evil.example"],
    ["protocol-relative URL", "//evil.example"],
    ["backslash trick", "/\\evil.example"],
    ["empty", ""],
    ["missing", undefined],
  ])("rejects %s", (_, value) => {
    expect(safeCallbackUrl(value)).toBe("/dashboard");
  });
});
