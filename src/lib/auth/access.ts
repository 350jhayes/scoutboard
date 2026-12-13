import { PERMISSIONS, can, type Permission, type Role } from "@/lib/auth/roles";

/**
 * Page-level access rules used by src/proxy.ts. Pure function so it is easy to test.
 * The proxy is an optimistic first gate; pages and API routes re-check on the server.
 */

export const SIGN_IN_PATH = "/sign-in";
export const HOME_PATH = "/dashboard";
export const FORBIDDEN_PATH = "/forbidden";

const PUBLIC_PATHS = [SIGN_IN_PATH] as const;

/** Path prefix → permission required to open it. First match wins. */
const ROUTE_PERMISSIONS: ReadonlyArray<readonly [prefix: string, permission: Permission]> = [
  ["/admin", PERMISSIONS.USERS_MANAGE],
  ["/players", PERMISSIONS.PLAYERS_READ],
  ["/reports/new", PERMISSIONS.REPORTS_CREATE],
  ["/reports", PERMISSIONS.REPORTS_READ_APPROVED],
  ["/boards", PERMISSIONS.BOARDS_READ],
  ["/watchlists", PERMISSIONS.WATCHLISTS_MANAGE],
];

export type AccessDecision =
  | { type: "allow" }
  | { type: "redirect"; to: string; reason: "unauthenticated" | "forbidden" | "signed-in" };

function matchesPrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

export function requiredPermissionFor(pathname: string): Permission | null {
  const rule = ROUTE_PERMISSIONS.find(([prefix]) => matchesPrefix(pathname, prefix));
  return rule ? rule[1] : null;
}

export function decideAccess(pathname: string, role: Role | null): AccessDecision {
  const isPublic = PUBLIC_PATHS.some((p) => matchesPrefix(pathname, p));

  if (isPublic) {
    return role ? { type: "redirect", to: HOME_PATH, reason: "signed-in" } : { type: "allow" };
  }

  if (!role) {
    const callbackUrl = pathname === "/" ? "" : `?callbackUrl=${encodeURIComponent(pathname)}`;
    return { type: "redirect", to: `${SIGN_IN_PATH}${callbackUrl}`, reason: "unauthenticated" };
  }

  if (pathname === "/") return { type: "redirect", to: HOME_PATH, reason: "signed-in" };

  const permission = requiredPermissionFor(pathname);
  if (permission && !can(role, permission)) {
    return { type: "redirect", to: FORBIDDEN_PATH, reason: "forbidden" };
  }

  return { type: "allow" };
}

/** Only allow same-site relative callback URLs (prevents open redirects). */
export function safeCallbackUrl(value: string | null | undefined): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) {
    return HOME_PATH;
  }
  return value;
}
