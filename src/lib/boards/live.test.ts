import { describe, expect, it } from "vitest";
import { changedRowKeys, describeChanges, diffRows, remoteAction } from "@/lib/boards/live";
import { moveRow, renameTier, type BoardRow } from "@/lib/boards/rows";

const p = (id: string): BoardRow => ({ kind: "player", playerId: id });
const t = (id: string, label = `Tier ${id}`): BoardRow => ({ kind: "tier", id, label });

// Tier A holds a, b, c; tier B holds d, e.
const board: BoardRow[] = [t("A"), p("a"), p("b"), p("c"), t("B"), p("d"), p("e")];
const names: Record<string, string> = { a: "Ari Cole", b: "Bo Park", c: "Cy Hale", e: "Eli Ruiz" };
const nameOf = (id: string) => names[id] ?? null;

describe("remoteAction", () => {
  it("ignores versions we already have, including our own save coming back", () => {
    expect(remoteAction({ remoteVersion: 4, localVersion: 4, busy: false })).toBe("ignore");
    expect(remoteAction({ remoteVersion: 3, localVersion: 4, busy: true })).toBe("ignore");
  });

  it("applies newer versions when idle and defers them while busy", () => {
    expect(remoteAction({ remoteVersion: 5, localVersion: 4, busy: false })).toBe("apply");
    expect(remoteAction({ remoteVersion: 5, localVersion: 4, busy: true })).toBe("defer");
  });
});

describe("diffRows", () => {
  it("finds nothing when the order is the same", () => {
    expect(diffRows(board, [...board])).toEqual([]);
  });

  it("counts only the row that was dragged, not the rows it jumped over", () => {
    const after = moveRow(board, "p:e", "p:a"); // e jumps to the top of tier A
    expect(diffRows(board, after)).toEqual([{ kind: "moved", row: p("e") }]);
  });

  it("reports added, removed and renamed rows", () => {
    const after = renameTier([...board.filter((r) => r !== board[2]), p("f")], "B", "Sleepers");
    expect(diffRows(board, after)).toEqual(
      expect.arrayContaining([
        { kind: "renamed", row: t("B", "Sleepers") },
        { kind: "added", row: p("f") },
        { kind: "removed", row: p("b") },
      ]),
    );
    expect(diffRows(board, after)).toHaveLength(3);
  });

  it("highlights changed rows that are still on the board", () => {
    const after = [...moveRow(board, "p:d", "p:a").filter((r) => r !== board[2]), p("f")];
    expect(changedRowKeys(diffRows(board, after)).sort()).toEqual(["p:d", "p:f"]);
  });
});

describe("describeChanges", () => {
  const say = (after: BoardRow[]) =>
    describeChanges("Sam Ortiz", diffRows(board, after), after, nameOf);

  it("names the player and their new rank for a single move", () => {
    expect(say(moveRow(board, "p:e", "p:b"))).toBe("Sam Ortiz moved Eli Ruiz to #2");
  });

  it("describes adds, removals and tier edits", () => {
    expect(say([...board, p("a2")])).toBe("Sam Ortiz added a player at #6");
    expect(say(board.filter((r) => r !== board[1]))).toBe("Sam Ortiz removed Ari Cole");
    expect(say(renameTier(board, "A", "Blue chip"))).toBe("Sam Ortiz renamed a tier to Blue chip");
    expect(say([...board, t("C", "Depth")])).toBe("Sam Ortiz added the Depth tier");
  });

  it("summarizes a save with several edits", () => {
    expect(say([...board, p("f"), p("g")])).toBe("Sam Ortiz made 2 changes to the board");
  });

  it("still says something when the order didn't change", () => {
    expect(say([...board])).toBe("Sam Ortiz saved the board");
  });
});
