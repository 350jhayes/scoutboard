# 0003: How roles and permissions work

- Status: Accepted
- Date: 2026-12-11

## Context

Five roles (admin, gm, scout, analyst, coach) have overlapping abilities. If code checks role
names directly (`if (role === "gm" || role === "admin")`), those checks get scattered and drift
apart, and changing what a role can do means hunting through the codebase.

## Decision

- `src/lib/auth/roles.ts` is the single source of truth. It defines `ROLES`, `PERMISSIONS` and a
  `ROLE_PERMISSIONS` map.
- Code asks **"can this role do X?"** with `can(role, PERMISSIONS.X)`, never "is this role Y?".
- ESLint (`no-restricted-syntax`) fails the build if a role string literal appears anywhere else.
- Permissions are enforced at three layers:
  1. `proxy.ts`: optimistic page-level redirects using route rules in `access.ts`
  2. Server components: `requirePermission()` before loading protected data
  3. API: `withApi({ access: { permission } })`, using the role freshly loaded from the DB
- Hiding UI (e.g. the Admin nav link) is a convenience, never the enforcement.

## Consequences

- Changing a role's abilities is a one-line edit, and the permission matrix tests show exactly
  what changed.
- Permissions are coarse-grained (per action, not per record). Record-level rules, like "scouts
  edit only their own drafts", will live in the relevant service functions and be tested there.
