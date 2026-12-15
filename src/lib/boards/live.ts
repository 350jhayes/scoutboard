import { annotateRows, rowKey, type BoardRow } from "@/lib/boards/rows";

/**
 * Rules for live boards: when an open board takes someone else's save, and how that change
 * is shown and announced. Pure, so the rules are unit-tested apart from Ably and React.
 */

export type RemoteAction = "ignore" | "apply" | "defer";

/**
 * What to do when another person's save arrives.
 * - ignore: we already have that version (often our own save coming back).
 * - defer: we're mid-drag, saving, or have unsaved changes. Applying now would yank rows
 *   out from under the user; take it once idle. (If our pending save was based on the
 *   older version, the server answers 409 and the usual reload path runs.)
 * - apply: we're idle, so load the new order now.
 */
export function remoteAction(input: {
  remoteVersion: number;
  localVersion: number;
  busy: boolean;
}): RemoteAction {
  if (input.remoteVersion <= input.localVersion) return "ignore";
  return input.busy ? "defer" : "apply";
}

/**
 * Indexes (into `seq`) of one longest strictly increasing subsequence. Rows on it kept
 * their relative order; every other shared row is one somebody actually moved.
 */
function longestIncreasing(seq: readonly number[]): Set<number> {
  const tails: number[] = []; // index into seq of the smallest tail for each length
  const prev: number[] = new Array<number>(seq.length).fill(-1);
  seq.forEach((value, i) => {
    let lo = 0;
    let hi = tails.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (seq[tails[mid]!]! < value) lo = mid + 1;
      else hi = mid;
    }
    if (lo > 0) prev[i] = tails[lo - 1]!;
    tails[lo] = i;
  });
  const keep = new Set<number>();
  for (let i = tails.at(-1) ?? -1; i >= 0; i = prev[i]!) keep.add(i);
  return keep;
}

export type BoardChange =
  | { kind: "moved"; row: BoardRow }
  | { kind: "added"; row: BoardRow }
  | { kind: "removed"; row: BoardRow }
  | { kind: "renamed"; row: BoardRow & { kind: "tier" } };

/**
 * The smallest set of edits that explains `before` → `after`. Moving one player five spots
 * shifts the rows in between too, but only the player itself counts as moved.
 */
export function diffRows(before: readonly BoardRow[], after: readonly BoardRow[]): BoardChange[] {
  const oldIndex = new Map(before.map((row, i) => [rowKey(row), i]));
  const newKeys = new Set(after.map(rowKey));

  const shared = after.filter((row) => oldIndex.has(rowKey(row)));
  const inOrder = longestIncreasing(shared.map((row) => oldIndex.get(rowKey(row))!));

  const changes: BoardChange[] = [];
  shared.forEach((row, i) => {
    if (!inOrder.has(i)) changes.push({ kind: "moved", row });
    const old = before[oldIndex.get(rowKey(row))!]!;
    if (row.kind === "tier" && old.kind === "tier" && old.label !== row.label) {
      changes.push({ kind: "renamed", row });
    }
  });
  for (const row of after) if (!oldIndex.has(rowKey(row))) changes.push({ kind: "added", row });
  for (const row of before) if (!newKeys.has(rowKey(row))) changes.push({ kind: "removed", row });
  return changes;
}

/** Keys of rows to highlight: the ones someone moved, added or renamed (still on the board). */
export function changedRowKeys(changes: readonly BoardChange[]): string[] {
  return changes.filter((c) => c.kind !== "removed").map((c) => rowKey(c.row));
}

/**
 * One sentence for the screen-reader live region and the visible notice, e.g.
 * "Sam Ortiz moved Jalen Price to #3". Several edits in one save are summarized.
 */
export function describeChanges(
  actor: string,
  changes: readonly BoardChange[],
  after: readonly BoardRow[],
  playerName: (playerId: string) => string | null,
): string {
  if (changes.length === 0) return `${actor} saved the board`;
  if (changes.length > 1) return `${actor} made ${changes.length} changes to the board`;

  const change = changes[0]!;
  const row = change.row;
  if (row.kind === "tier") {
    const tier = `the ${row.label} tier`;
    if (change.kind === "moved") return `${actor} moved ${tier}`;
    if (change.kind === "added") return `${actor} added ${tier}`;
    if (change.kind === "removed") return `${actor} removed ${tier}`;
    return `${actor} renamed a tier to ${row.label}`;
  }

  const name = playerName(row.playerId) ?? "a player";
  if (change.kind === "removed") return `${actor} removed ${name}`;
  const key = rowKey(row);
  const annotated = annotateRows(after).find((r) => r.key === key);
  const rank = annotated?.kind === "player" ? ` to #${annotated.rank}` : "";
  return change.kind === "added"
    ? `${actor} added ${name}${rank.replace(" to ", " at ")}`
    : `${actor} moved ${name}${rank}`;
}
