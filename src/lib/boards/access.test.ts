import { describe, expect, it } from "vitest";
import {
  canDeleteBoard,
  canEditBoards,
  canEditWatchlist,
  canViewBoards,
  canViewWatchlist,
} from "@/lib/boards/access";
import { ROLE_VALUES, ROLES, type Role } from "@/lib/auth/roles";

const as = (role: Role, id = "me") => ({ id, role });

describe("boards", () => {
  it("every role can view boards", () => {
    for (const role of ROLE_VALUES) expect(canViewBoards(as(role)), role).toBe(true);
  });

  it("only GMs, analysts and admins edit boards", () => {
    const editors = ROLE_VALUES.filter((role) => canEditBoards(as(role)));
    expect(editors.sort()).toEqual([ROLES.ADMIN, ROLES.ANALYST, ROLES.GM].sort());
  });

  it("any editor can edit any board, but only the owner deletes it", () => {
    expect(canDeleteBoard(as(ROLES.GM, "me"), { ownerId: "me" })).toBe(true);
    expect(canDeleteBoard(as(ROLES.GM, "me"), { ownerId: "someone" })).toBe(false);
    expect(canDeleteBoard(as(ROLES.ANALYST, "me"), { ownerId: "someone" })).toBe(false);
  });

  it("admins can delete any board", () => {
    expect(canDeleteBoard(as(ROLES.ADMIN), { ownerId: "someone" })).toBe(true);
  });

  it("an owner who lost edit rights can't delete their board", () => {
    expect(canDeleteBoard(as(ROLES.SCOUT, "me"), { ownerId: "me" })).toBe(false);
  });
});

describe("watchlists", () => {
  const mine = { ownerId: "me", shared: false };
  const theirsPrivate = { ownerId: "them", shared: false };
  const theirsShared = { ownerId: "them", shared: true };

  it("owners see and edit their own lists, private or shared", () => {
    for (const role of ROLE_VALUES) {
      expect(canViewWatchlist(as(role), mine), role).toBe(true);
      expect(canEditWatchlist(as(role), mine), role).toBe(true);
      expect(canEditWatchlist(as(role), { ...mine, shared: true }), role).toBe(true);
    }
  });

  it("other people's private lists are invisible", () => {
    expect(canViewWatchlist(as(ROLES.ADMIN), theirsPrivate)).toBe(false);
    expect(canViewWatchlist(as(ROLES.GM), theirsPrivate)).toBe(false);
  });

  it("shared lists are visible to staff but read-only", () => {
    expect(canViewWatchlist(as(ROLES.COACH), theirsShared)).toBe(true);
    expect(canEditWatchlist(as(ROLES.COACH), theirsShared)).toBe(false);
    expect(canEditWatchlist(as(ROLES.ADMIN), theirsShared)).toBe(false);
  });
});
