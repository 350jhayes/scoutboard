import { BOARD_LIMITS } from "@/lib/boards/config";

/**
 * A big board is ONE ordered list that mixes player rows and tier dividers, exactly as it
 * is drawn and dragged. Rank and tier are never stored: they are derived from position,
 * so they can't disagree with what's on screen. Pure functions, shared by the API
 * (validation), the board UI (moves) and tests.
 */

export type PlayerRow = { kind: "player"; playerId: string };
export type TierRow = { kind: "tier"; id: string; label: string };
export type BoardRow = PlayerRow | TierRow;

/** Stable key for drag and drop and React lists: players by id, tiers by their own id. */
export function rowKey(row: BoardRow): string {
  return row.kind === "player" ? `p:${row.playerId}` : `t:${row.id}`;
}

export type AnnotatedPlayerRow = {
  kind: "player";
  row: PlayerRow;
  key: string;
  rank: number;
  tier: number;
};
export type AnnotatedTierRow = {
  kind: "tier";
  row: TierRow;
  key: string;
  tier: number;
  size: number;
};
export type AnnotatedRow = AnnotatedPlayerRow | AnnotatedTierRow;

/**
 * Adds rank (players only, from 1) and tier number (0 = above the first divider, then 1,
 * 2, …) to every row. A divider's `size` is how many players sit under it.
 */
export function annotateRows(rows: readonly BoardRow[]): AnnotatedRow[] {
  const out: AnnotatedRow[] = [];
  let rank = 0;
  let tier = 0;
  let divider: AnnotatedTierRow | null = null;
  for (const row of rows) {
    if (row.kind === "tier") {
      tier += 1;
      divider = { kind: "tier", row, key: rowKey(row), tier, size: 0 };
      out.push(divider);
    } else {
      rank += 1;
      if (divider) divider.size += 1;
      out.push({ kind: "player", row, key: rowKey(row), rank, tier });
    }
  }
  return out;
}

export function playerIds(rows: readonly BoardRow[]): string[] {
  return rows.filter((r): r is PlayerRow => r.kind === "player").map((r) => r.playerId);
}

export function tierCount(rows: readonly BoardRow[]): number {
  return rows.filter((r) => r.kind === "tier").length;
}

/** Moves the row with key `from` to where the row with key `to` is (dnd-kit semantics). */
export function moveRow(rows: readonly BoardRow[], from: string, to: string): BoardRow[] {
  const oldIndex = rows.findIndex((r) => rowKey(r) === from);
  const newIndex = rows.findIndex((r) => rowKey(r) === to);
  if (oldIndex < 0 || newIndex < 0 || oldIndex === newIndex) return [...rows];
  const next = [...rows];
  const [moved] = next.splice(oldIndex, 1);
  next.splice(newIndex, 0, moved!);
  return next;
}

/** Moves a row one step up or down (the keyboard-free "move" buttons). */
export function shiftRow(rows: readonly BoardRow[], key: string, by: -1 | 1): BoardRow[] {
  const index = rows.findIndex((r) => rowKey(r) === key);
  const target = rows[index + by];
  return index < 0 || !target ? [...rows] : moveRow(rows, key, rowKey(target));
}

/** Appends a player at the bottom of the board. No-op if they're already on it. */
export function addPlayer(rows: readonly BoardRow[], playerId: string): BoardRow[] {
  if (rows.some((r) => r.kind === "player" && r.playerId === playerId)) return [...rows];
  return [...rows, { kind: "player", playerId }];
}

/** Appends a tier divider at the bottom; drag it into place. */
export function addTier(rows: readonly BoardRow[], id: string, label: string): BoardRow[] {
  return [...rows, { kind: "tier", id, label }];
}

export function renameTier(rows: readonly BoardRow[], id: string, label: string): BoardRow[] {
  return rows.map((r) => (r.kind === "tier" && r.id === id ? { ...r, label } : r));
}

/** Removes a player or a divider (the divider's players join the tier above). */
export function removeRow(rows: readonly BoardRow[], key: string): BoardRow[] {
  return rows.filter((r) => rowKey(r) !== key);
}

/**
 * Structural problems with a board's rows: duplicates, limits, blank tier names. The
 * service separately checks that every player exists and plays the board's sport.
 */
export function rowIssues(rows: readonly BoardRow[]): string[] {
  const issues: string[] = [];
  const ids = playerIds(rows);
  if (new Set(ids).size !== ids.length) issues.push("A player can only be on a board once");
  if (ids.length > BOARD_LIMITS.playersMax) {
    issues.push(`A board holds at most ${BOARD_LIMITS.playersMax} players`);
  }
  const tiers = rows.filter((r): r is TierRow => r.kind === "tier");
  if (tiers.length > BOARD_LIMITS.tiersMax) {
    issues.push(`A board has at most ${BOARD_LIMITS.tiersMax} tiers`);
  }
  if (new Set(tiers.map((t) => t.id)).size !== tiers.length) issues.push("Duplicate tier id");
  if (tiers.some((t) => !t.label.trim())) issues.push("Tier names can't be blank");
  return issues;
}

/**
 * Board rank vs consensus rank: positive means the board is higher on the player than
 * the consensus grade order (e.g. consensus #9, board #5 → +4).
 */
export function rankDelta(boardRank: number, consensusRank: number | null): number | null {
  return consensusRank == null ? null : consensusRank - boardRank;
}
