/**
 * Single source of truth for roles and permissions.
 *
 * Every route, model, page and test imports from here. Role string literals anywhere
 * else are a lint error (see eslint.config.mjs). Code checks *permissions*, not roles,
 * so changing what a role can do is a one-line edit to ROLE_PERMISSIONS.
 */

export const ROLES = {
  ADMIN: "admin",
  GM: "gm",
  SCOUT: "scout",
  ANALYST: "analyst",
  COACH: "coach",
} as const;

export type Role = (typeof ROLES)[keyof typeof ROLES];

/** Tuple form for z.enum() and Mongoose enum validators. */
export const ROLE_VALUES = Object.values(ROLES) as [Role, ...Role[]];

export const ROLE_LABELS: Record<Role, string> = {
  [ROLES.ADMIN]: "Admin",
  [ROLES.GM]: "General Manager",
  [ROLES.SCOUT]: "Scout",
  [ROLES.ANALYST]: "Analyst",
  [ROLES.COACH]: "Coach",
};

export const PERMISSIONS = {
  PLAYERS_READ: "players:read",
  PLAYERS_WRITE: "players:write",
  /** Read reports in every workflow state (draft, pending, approved, rejected). */
  REPORTS_READ_ALL: "reports:read:all",
  /** Read approved reports only. */
  REPORTS_READ_APPROVED: "reports:read:approved",
  REPORTS_CREATE: "reports:create",
  REPORTS_SUBMIT: "reports:submit",
  /** Approve or reject a pending report. */
  REPORTS_REVIEW: "reports:review",
  BOARDS_READ: "boards:read",
  /** Create boards and edit any board (reorder, tiers, rename). */
  BOARDS_WRITE: "boards:write",
  /** Delete any board, not just your own. */
  BOARDS_MANAGE: "boards:manage",
  /** Own watchlists: create, share, add and remove players. */
  WATCHLISTS_MANAGE: "watchlists:manage",
  /** Generate an AI summary of a player's approved reports (costs money; rate-limited). */
  AI_SUMMARIZE: "ai:summarize",
  USERS_MANAGE: "users:manage",
  AUDIT_READ: "audit:read",
} as const;

export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

const P = PERMISSIONS;

const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  [ROLES.ADMIN]: Object.values(P),
  [ROLES.GM]: [
    P.PLAYERS_READ,
    P.PLAYERS_WRITE,
    P.REPORTS_READ_ALL,
    P.REPORTS_READ_APPROVED,
    P.REPORTS_CREATE,
    P.REPORTS_SUBMIT,
    P.REPORTS_REVIEW,
    P.BOARDS_READ,
    P.BOARDS_WRITE,
    P.WATCHLISTS_MANAGE,
    P.AI_SUMMARIZE,
  ],
  [ROLES.SCOUT]: [
    P.PLAYERS_READ,
    P.REPORTS_READ_ALL,
    P.REPORTS_READ_APPROVED,
    P.REPORTS_CREATE,
    P.REPORTS_SUBMIT,
    P.BOARDS_READ,
    P.WATCHLISTS_MANAGE,
    P.AI_SUMMARIZE,
  ],
  [ROLES.ANALYST]: [
    P.PLAYERS_READ,
    P.PLAYERS_WRITE,
    P.REPORTS_READ_ALL,
    P.REPORTS_READ_APPROVED,
    P.REPORTS_CREATE,
    P.REPORTS_SUBMIT,
    P.BOARDS_READ,
    P.BOARDS_WRITE,
    P.WATCHLISTS_MANAGE,
    P.AI_SUMMARIZE,
  ],
  [ROLES.COACH]: [
    P.PLAYERS_READ,
    P.REPORTS_READ_APPROVED,
    P.BOARDS_READ,
    P.WATCHLISTS_MANAGE,
    P.AI_SUMMARIZE,
  ],
};

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLE_VALUES as readonly string[]).includes(value);
}

export function can(role: Role | null | undefined, permission: Permission): boolean {
  if (!role) return false;
  return ROLE_PERMISSIONS[role].includes(permission);
}

export function permissionsFor(role: Role): readonly Permission[] {
  return ROLE_PERMISSIONS[role];
}

/** Roles offered as one-click demo logins, in display order. */
export const DEMO_ROLES: readonly Role[] = [
  ROLES.GM,
  ROLES.SCOUT,
  ROLES.ANALYST,
  ROLES.COACH,
  ROLES.ADMIN,
];

export function demoEmailFor(role: Role): string {
  return `demo-${role}@scoutboard.dev`;
}
