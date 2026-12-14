import type { Route } from "next";
import { PERMISSIONS, can, type Permission, type Role } from "@/lib/auth/roles";
import {
  IconBoards,
  IconDashboard,
  IconPlayers,
  IconReports,
  IconUsers,
  IconWatchlist,
} from "@/components/ui/icons";

export type NavItem = {
  href: Route;
  label: string;
  icon: (props: { className?: string }) => React.ReactNode;
  permission?: Permission;
  section: "main" | "management";
};

export const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: IconDashboard, section: "main" },
  {
    href: "/players",
    label: "Players",
    icon: IconPlayers,
    permission: PERMISSIONS.PLAYERS_READ,
    section: "main",
  },
  {
    href: "/reports",
    label: "Reports",
    icon: IconReports,
    permission: PERMISSIONS.REPORTS_READ_APPROVED,
    section: "main",
  },
  {
    href: "/boards",
    label: "Big Boards",
    icon: IconBoards,
    permission: PERMISSIONS.BOARDS_READ,
    section: "main",
  },
  {
    href: "/watchlists",
    label: "Watchlists",
    icon: IconWatchlist,
    permission: PERMISSIONS.WATCHLISTS_MANAGE,
    section: "main",
  },
  {
    href: "/admin/users",
    label: "Users",
    icon: IconUsers,
    permission: PERMISSIONS.USERS_MANAGE,
    section: "management",
  },
];

/** Hiding links is UX only. The proxy, pages and API routes enforce access. */
export function navItemsFor(role: Role): NavItem[] {
  return NAV_ITEMS.filter((item) => !item.permission || can(role, item.permission));
}
