import { PERMISSIONS, can } from "@/lib/auth/roles";
import type { Viewer } from "@/lib/reports/visibility";

/**
 * Who can do what with boards and watchlists. Pure, so pages, API services and tests share
 * one answer. Hiding a button is UX only: the services call these again.
 *
 * Boards are team-wide: everyone with boards:read sees every board, anyone with
 * boards:write can edit any board (a shared war room; versions stop overwrites), and only
 * the board's owner, or boards:manage, can delete it.
 *
 * Watchlists belong to one person. Private ones are visible only to their owner (to
 * anyone else they don't exist: 404). Shared ones are visible to all staff but only the
 * owner changes them.
 */

export type { Viewer };

export function canViewBoards(viewer: Viewer): boolean {
  return can(viewer.role, PERMISSIONS.BOARDS_READ);
}

export function canEditBoards(viewer: Viewer): boolean {
  return can(viewer.role, PERMISSIONS.BOARDS_WRITE);
}

export function canDeleteBoard(viewer: Viewer, board: { ownerId: string }): boolean {
  return (
    can(viewer.role, PERMISSIONS.BOARDS_MANAGE) ||
    (canEditBoards(viewer) && board.ownerId === viewer.id)
  );
}

export type WatchlistAccessInfo = { ownerId: string; shared: boolean };

export function canViewWatchlist(viewer: Viewer, list: WatchlistAccessInfo): boolean {
  return (
    can(viewer.role, PERMISSIONS.WATCHLISTS_MANAGE) && (list.ownerId === viewer.id || list.shared)
  );
}

export function canEditWatchlist(viewer: Viewer, list: WatchlistAccessInfo): boolean {
  return can(viewer.role, PERMISSIONS.WATCHLISTS_MANAGE) && list.ownerId === viewer.id;
}

/** Mongo filter for the watchlists a viewer can see: their own, plus shared ones. */
export function watchlistVisibilityFilter(
  viewer: Viewer,
  ownerId: unknown = viewer.id,
): Record<string, unknown> {
  return { $or: [{ owner: ownerId }, { shared: true }] };
}
