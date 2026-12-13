import { describe, expect, it } from "vitest";
import { BOARD_LIMITS } from "@/lib/boards/config";
import { rowIssues } from "@/lib/boards/rows";
import { generateBoards } from "@/lib/seed/boards";
import { generatePlayers } from "@/lib/seed/players";
import { toBoardRow } from "@/models/Board";

const players = generatePlayers();
const byId = new Map(players.map((p) => [String(p._id), p]));
const now = new Date("2027-03-01T12:00:00Z");
const data = generateBoards(players, { now });

describe("synthetic board generator", () => {
  it("makes four boards, two per sport", () => {
    expect(data.boards.map((b) => b.sport).sort()).toEqual(["nba", "nba", "nfl", "nfl"]);
  });

  it("only puts the board's sport on each board, within limits", () => {
    for (const board of data.boards) {
      const rows = board.rows.map(toBoardRow);
      expect(rowIssues(rows), board.name).toEqual([]);
      for (const row of board.rows) {
        if (row.kind === "player") expect(byId.get(String(row.player))!.sport).toBe(board.sport);
      }
      expect(rows.filter((r) => r.kind === "tier").length).toBeLessThanOrEqual(
        BOARD_LIMITS.tiersMax,
      );
    }
  });

  it("starts each board with a tier and never ends on an empty one", () => {
    for (const board of data.boards) {
      expect(board.rows[0]!.kind, board.name).toBe("tier");
      expect(board.rows.at(-1)!.kind, board.name).toBe("player");
    }
  });

  it("follows consensus loosely: the top of the board is mostly highly graded", () => {
    const main = data.boards.find((b) => b.name === "2027 NFL Big Board")!;
    const top10 = main.rows
      .flatMap((r) => (r.kind === "player" ? [byId.get(String(r.player))!] : []))
      .slice(0, 10);
    const avg = top10.reduce((sum, p) => sum + p.baselineGrade, 0) / top10.length;
    expect(avg).toBeGreaterThan(7.5);
  });

  it("gives five demo users a default list and shares two lists", () => {
    expect(data.watchlists.filter((w) => w.isDefault)).toHaveLength(5);
    expect(
      data.watchlists
        .filter((w) => w.shared)
        .map((w) => w.name)
        .sort(),
    ).toEqual(["Combine Risers", "QB Room 2027"]);
  });

  it("is deterministic for a given seed and time", () => {
    const again = generateBoards(players, { now });
    expect(again).toEqual(data);
  });
});
