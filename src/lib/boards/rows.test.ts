import { describe, expect, it } from "vitest";
import { BOARD_LIMITS, nextTierLabel } from "@/lib/boards/config";
import {
  addPlayer,
  addTier,
  annotateRows,
  moveRow,
  playerIds,
  rankDelta,
  removeRow,
  renameTier,
  rowIssues,
  rowKey,
  shiftRow,
  type BoardRow,
} from "@/lib/boards/rows";

const p = (id: string): BoardRow => ({ kind: "player", playerId: id });
const t = (id: string, label = `Tier ${id}`): BoardRow => ({ kind: "tier", id, label });

// Tier A holds a and b; tier B holds c and d.
const board: BoardRow[] = [t("A"), p("a"), p("b"), t("B"), p("c"), p("d")];
const keys = (rows: BoardRow[]) => rows.map(rowKey);

describe("rowKey", () => {
  it("prefixes players and tiers so ids can't collide", () => {
    expect(rowKey(p("x"))).toBe("p:x");
    expect(rowKey(t("x"))).toBe("t:x");
  });
});

describe("annotateRows", () => {
  it("ranks players from 1 and skips dividers", () => {
    const ranks = annotateRows(board).flatMap((r) => (r.kind === "player" ? [r.rank] : []));
    expect(ranks).toEqual([1, 2, 3, 4]);
  });

  it("puts each player in the tier of the divider above them", () => {
    const tiers = annotateRows(board).flatMap((r) =>
      r.kind === "player" ? [[r.row.playerId, r.tier]] : [],
    );
    expect(tiers).toEqual([
      ["a", 1],
      ["b", 1],
      ["c", 2],
      ["d", 2],
    ]);
  });

  it("counts the players under each divider", () => {
    const sizes = annotateRows(board).flatMap((r) => (r.kind === "tier" ? [r.size] : []));
    expect(sizes).toEqual([2, 2]);
  });

  it("uses tier 0 for players above the first divider", () => {
    const [first] = annotateRows([p("a"), t("A"), p("b")]);
    expect(first).toMatchObject({ kind: "player", rank: 1, tier: 0 });
  });

  it("handles an empty board", () => {
    expect(annotateRows([])).toEqual([]);
  });
});

describe("moveRow", () => {
  it("moves a player down to another row's position", () => {
    expect(keys(moveRow(board, "p:a", "p:c"))).toEqual(["t:A", "p:b", "t:B", "p:c", "p:a", "p:d"]);
  });

  it("moves a player up across a tier divider, changing their tier", () => {
    const moved = moveRow(board, "p:d", "p:b");
    expect(keys(moved)).toEqual(["t:A", "p:a", "p:d", "p:b", "t:B", "p:c"]);
    const d = annotateRows(moved).find((r) => r.key === "p:d");
    expect(d).toMatchObject({ rank: 2, tier: 1 });
  });

  it("moves a divider, re-tiering the players it passes", () => {
    const moved = moveRow(board, "t:B", "p:b");
    expect(keys(moved)).toEqual(["t:A", "p:a", "t:B", "p:b", "p:c", "p:d"]);
  });

  it("returns an unchanged copy for unknown keys or a no-op move", () => {
    expect(moveRow(board, "p:zz", "p:a")).toEqual(board);
    expect(moveRow(board, "p:a", "p:a")).toEqual(board);
    expect(moveRow(board, "p:a", "p:a")).not.toBe(board);
  });
});

describe("shiftRow", () => {
  it("moves one step up or down", () => {
    expect(keys(shiftRow(board, "p:b", -1))).toEqual(["t:A", "p:b", "p:a", "t:B", "p:c", "p:d"]);
    expect(keys(shiftRow(board, "p:b", 1))).toEqual(["t:A", "p:a", "t:B", "p:b", "p:c", "p:d"]);
  });

  it("stops at the ends", () => {
    expect(shiftRow(board, "t:A", -1)).toEqual(board);
    expect(shiftRow(board, "p:d", 1)).toEqual(board);
  });
});

describe("editing rows", () => {
  it("appends a new player once", () => {
    expect(playerIds(addPlayer(board, "e"))).toEqual(["a", "b", "c", "d", "e"]);
    expect(addPlayer(board, "a")).toEqual(board);
  });

  it("appends, renames and removes tiers", () => {
    const added = addTier(board, "C", "Late");
    expect(added.at(-1)).toEqual(t("C", "Late"));
    expect(renameTier(added, "C", "Day 3").at(-1)).toEqual(t("C", "Day 3"));
    expect(keys(removeRow(board, "t:B"))).toEqual(["t:A", "p:a", "p:b", "p:c", "p:d"]);
  });

  it("suggests tier names in order, then numbers", () => {
    expect(nextTierLabel(0)).toMatch(/^Tier 1/);
    expect(nextTierLabel(99)).toBe("Tier 100");
  });
});

describe("rowIssues", () => {
  it("accepts a valid board", () => {
    expect(rowIssues(board)).toEqual([]);
  });

  it("rejects duplicate players and duplicate tier ids", () => {
    expect(rowIssues([p("a"), p("a")])).toContain("A player can only be on a board once");
    expect(rowIssues([t("A"), t("A")])).toContain("Duplicate tier id");
  });

  it("rejects blank tier names", () => {
    expect(rowIssues([t("A", "   ")])).toContain("Tier names can't be blank");
  });

  it("enforces the player and tier limits", () => {
    const many = Array.from({ length: BOARD_LIMITS.playersMax + 1 }, (_, i) => p(`p${i}`));
    expect(rowIssues(many)[0]).toMatch(/at most/);
    const tiers = Array.from({ length: BOARD_LIMITS.tiersMax + 1 }, (_, i) => t(`t${i}`));
    expect(rowIssues(tiers)[0]).toMatch(/at most/);
  });
});

describe("rankDelta", () => {
  it("is positive when the board ranks a player higher than consensus", () => {
    expect(rankDelta(5, 9)).toBe(4);
    expect(rankDelta(9, 5)).toBe(-4);
    expect(rankDelta(3, 3)).toBe(0);
    expect(rankDelta(3, null)).toBeNull();
  });
});
