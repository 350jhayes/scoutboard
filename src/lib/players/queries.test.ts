/**
 * Integration tests for player queries against a real MongoDB seeded with the demo class.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { toFilters, type PlayerQuery } from "@/lib/players/filters";
import { buildMatch, getPlayer, listPlayers, searchPlayers } from "@/lib/players/queries";
import { generatePlayers, seedPlayers } from "@/lib/seed/players";
import { SPORTS, type Sport } from "@/lib/sport";
import { Player } from "@/models/Player";
import { startTestDb, stopTestDb } from "../../../tests/helpers/db";

const all = generatePlayers();
const nfl = all.filter((p) => p.sport === SPORTS.NFL);

beforeAll(async () => {
  await startTestDb();
  await seedPlayers();
});
afterAll(stopTestDb);

const list = (query: PlayerQuery, sport: Sport = SPORTS.NFL, pageSize?: number) =>
  listPlayers(toFilters(query, sport), pageSize);

describe("listPlayers", () => {
  it("lists one sport, best grade first, 25 per page", async () => {
    const result = await list({});
    expect(result.total).toBe(90);
    expect(result.items).toHaveLength(25);
    expect(result.pageCount).toBe(4);
    const grades = result.items.map((p) => p.grade!);
    expect(grades).toEqual([...grades].sort((a, b) => b - a));
    expect(result.items.every((p) => p.sport === SPORTS.NFL)).toBe(true);
  });

  it("filters by position, class, projected round and minimum grade together", async () => {
    const result = await list({ pos: "WR", minGrade: 6 }, SPORTS.NFL, 50);
    const expected = nfl.filter((p) => p.position === "WR" && p.grade >= 6);
    expect(result.total).toBe(expected.length);
    expect(result.items.every((p) => p.position === "WR" && p.grade! >= 6)).toBe(true);

    const seniorsRound1 = await list({ class: "SR", round: 1 }, SPORTS.NFL, 50);
    expect(seniorsRound1.total).toBe(
      nfl.filter((p) => p.classYear === "SR" && p.projectedRound === 1).length,
    );
  });

  it("searches by name prefix, case-insensitively", async () => {
    const target = nfl[10]!;
    const result = await list({ q: target.lastName.slice(0, 4).toUpperCase() }, SPORTS.NFL, 50);
    expect(result.items.map((p) => p.id)).toContain(String(target._id));
  });

  it("requires every search term to match (first + last name)", async () => {
    const target = nfl[3]!;
    const result = await list({ q: `${target.firstName} ${target.lastName}` });
    expect(result.items[0]?.id).toBe(String(target._id));
    expect(result.items.every((p) => p.firstName === target.firstName)).toBe(true);
  });

  it("searches by school abbreviation", async () => {
    const abbr = nfl[0]!.school.abbr;
    const result = await list({ q: abbr }, SPORTS.NFL, 50);
    expect(result.total).toBe(nfl.filter((p) => p.school.abbr === abbr).length);
  });

  it("returns an empty page, not an error, when nothing matches", async () => {
    const result = await list({ q: "zzzznotaplayer" });
    expect(result).toMatchObject({ total: 0, items: [], page: 1, pageCount: 1 });
  });

  it("sorts missing values last in both directions (players who skipped the 40)", async () => {
    const missing = nfl.filter((p) => p.measurements.forty === undefined).length;
    expect(missing).toBeGreaterThan(0);

    for (const dir of ["asc", "desc"] as const) {
      const { items } = await list({ sort: "measure", dir }, SPORTS.NFL, 50);
      const all90 = [
        ...items,
        ...(await list({ sort: "measure", dir, page: 2 }, SPORTS.NFL, 50)).items,
      ];
      const values = all90.map((p) => p.listMeasure);
      const firstMissing = values.indexOf(null);
      expect(firstMissing).toBe(90 - missing);
      const present = values.slice(0, firstMissing) as number[];
      expect(present).toEqual([...present].sort((a, b) => (dir === "asc" ? a - b : b - a)));
    }
  });

  it("paginates without overlaps or gaps", async () => {
    const ids: string[] = [];
    for (let page = 1; page <= 4; page++) {
      ids.push(...(await list({ sort: "name", page })).items.map((p) => p.id));
    }
    expect(ids).toHaveLength(90);
    expect(new Set(ids).size).toBe(90);
  });

  it("clamps a page past the end to the last page", async () => {
    const result = await list({ page: 99 });
    expect(result.page).toBe(4);
    expect(result.items.length).toBeGreaterThan(0);
  });

  it("uses indexes for filtering and search (no collection scans)", async () => {
    for (const query of [{}, { pos: "QB" }, { q: "cas" }] satisfies PlayerQuery[]) {
      const plan = JSON.stringify(
        await Player.find(buildMatch(toFilters(query, SPORTS.NFL))).explain("queryPlanner"),
      );
      expect(plan, JSON.stringify(query)).toContain("IXSCAN");
      expect(plan, JSON.stringify(query)).not.toContain("COLLSCAN");
    }
  });
});

describe("getPlayer", () => {
  it("returns the full profile with newest season first", async () => {
    const source = all.find((p) => p.seasons.length >= 3)!;
    const player = await getPlayer(String(source._id));
    expect(player).toMatchObject({
      firstName: source.firstName,
      lastName: source.lastName,
      sport: source.sport,
    });
    expect(player!.seasons.map((s) => s.year)).toEqual(
      source.seasons.map((s) => s.year).sort((a, b) => b - a),
    );
    expect(player!.seasons[0]!.stats).toEqual(source.seasons.at(-1)!.stats);
    expect(player!.measurements.heightIn).toBe(source.measurements.heightIn);
  });

  it("returns null for unknown or malformed ids", async () => {
    expect(await getPlayer("6650f0c1a2b3c4d5e6f70812")).toBeNull();
    expect(await getPlayer("not-an-id")).toBeNull();
  });
});

describe("searchPlayers", () => {
  it("searches across both sports, best grade first, with a limit", async () => {
    const results = await searchPlayers("a", 20);
    expect(results.length).toBeLessThanOrEqual(20);
    const grades = results.map((r) => r.grade!);
    expect(grades).toEqual([...grades].sort((a, b) => b - a));

    const nbaPlayer = all.find((p) => p.sport === SPORTS.NBA)!;
    const hit = await searchPlayers(`${nbaPlayer.firstName} ${nbaPlayer.lastName}`);
    expect(hit[0]).toMatchObject({ id: String(nbaPlayer._id), sport: SPORTS.NBA });
  });

  it("returns nothing for a blank query", async () => {
    expect(await searchPlayers("  ")).toEqual([]);
  });
});

describe("Player model validation", () => {
  const base = () => ({
    ...generatePlayers()[0]!,
    _id: undefined,
    firstName: "Test",
    lastName: `Validation${Math.random()}`,
  });

  it("rejects a position from the other sport", async () => {
    await expect(
      Player.create({ ...base(), sport: SPORTS.NBA, position: "QB", seasons: [] }),
    ).rejects.toThrow(/not a NBA position/);
  });

  it("rejects stats that don't belong to the position", async () => {
    const doc = base();
    await expect(
      Player.create({ ...doc, seasons: [{ year: 2026, team: "CAS", stats: { ppg: 20 } }] }),
    ).rejects.toThrow(/Unknown stat "ppg"/);
  });

  it("derives search tokens on save", async () => {
    const created = await Player.create({ ...base(), lastName: "Zephyrine" });
    const stored = await Player.findById(created._id).select("+searchTokens").lean();
    expect(stored?.searchTokens).toContain("zephyrine");
    await Player.deleteOne({ _id: created._id });
  });
});
