import { describe, expect, it } from "vitest";
import {
  PERMISSIONS,
  ROLES,
  ROLE_VALUES,
  can,
  demoEmailFor,
  isRole,
  permissionsFor,
  type Permission,
  type Role,
} from "@/lib/auth/roles";

const ALL_PERMISSIONS = Object.values(PERMISSIONS);

function rolesWith(permission: Permission): Role[] {
  return ROLE_VALUES.filter((role) => can(role, permission));
}

describe("roles and permissions", () => {
  it("defines exactly the five product roles", () => {
    // eslint-disable-next-line no-restricted-syntax -- asserting the literal role set on purpose
    expect([...ROLE_VALUES].sort()).toEqual(["admin", "analyst", "coach", "gm", "scout"]);
  });

  it("only GMs and admins can approve or reject reports", () => {
    expect(rolesWith(PERMISSIONS.REPORTS_REVIEW).sort()).toEqual([ROLES.ADMIN, ROLES.GM].sort());
  });

  it("scouts can create and submit reports but not review them", () => {
    expect(can(ROLES.SCOUT, PERMISSIONS.REPORTS_CREATE)).toBe(true);
    expect(can(ROLES.SCOUT, PERMISSIONS.REPORTS_SUBMIT)).toBe(true);
    expect(can(ROLES.SCOUT, PERMISSIONS.REPORTS_REVIEW)).toBe(false);
  });

  it("coaches are read-mostly: approved reports only, no writes", () => {
    expect(can(ROLES.COACH, PERMISSIONS.REPORTS_READ_APPROVED)).toBe(true);
    expect(can(ROLES.COACH, PERMISSIONS.REPORTS_READ_ALL)).toBe(false);
    expect(can(ROLES.COACH, PERMISSIONS.REPORTS_CREATE)).toBe(false);
    expect(can(ROLES.COACH, PERMISSIONS.BOARDS_WRITE)).toBe(false);
    expect(can(ROLES.COACH, PERMISSIONS.PLAYERS_WRITE)).toBe(false);
  });

  it("only admins can manage users and read the audit log", () => {
    expect(rolesWith(PERMISSIONS.USERS_MANAGE)).toEqual([ROLES.ADMIN]);
    expect(rolesWith(PERMISSIONS.AUDIT_READ)).toEqual([ROLES.ADMIN]);
  });

  it("admins have every permission", () => {
    expect([...permissionsFor(ROLES.ADMIN)].sort()).toEqual([...ALL_PERMISSIONS].sort());
  });

  it("every role can read players and manage its own watchlists", () => {
    for (const role of ROLE_VALUES) {
      expect(can(role, PERMISSIONS.PLAYERS_READ), role).toBe(true);
      expect(can(role, PERMISSIONS.WATCHLISTS_MANAGE), role).toBe(true);
    }
  });

  it("every permission is granted to at least one role (no dead permissions)", () => {
    for (const permission of ALL_PERMISSIONS) {
      expect(rolesWith(permission).length, permission).toBeGreaterThan(0);
    }
  });

  it("denies everything when there is no role", () => {
    expect(can(null, PERMISSIONS.PLAYERS_READ)).toBe(false);
    expect(can(undefined, PERMISSIONS.PLAYERS_READ)).toBe(false);
  });

  it("isRole only accepts known roles", () => {
    expect(isRole(ROLES.GM)).toBe(true);
    expect(isRole("owner")).toBe(false);
    expect(isRole("GM")).toBe(false);
    expect(isRole(undefined)).toBe(false);
  });

  it("builds demo emails per role", () => {
    expect(demoEmailFor(ROLES.SCOUT)).toBe("demo-scout@scoutboard.dev");
  });
});
