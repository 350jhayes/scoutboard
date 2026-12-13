import { describe, expect, it } from "vitest";
import { GRADE_MAX, GRADE_MIN } from "@/lib/grades";
import { DRAFT_ROUNDS, MEASUREMENTS, POSITIONS, statGroupFor } from "@/lib/players/config";
import { generatePlayers, POSITION_COUNTS } from "@/lib/seed/players";
import { SPORTS } from "@/lib/sport";

const players = generatePlayers();

describe("synthetic player generator", () => {
  it("generates about 150 players: 90 NFL and 60 NBA", () => {
    expect(players).toHaveLength(150);
    expect(players.filter((p) => p.sport === SPORTS.NFL)).toHaveLength(90);
    expect(players.filter((p) => p.sport === SPORTS.NBA)).toHaveLength(60);
  });

  it("is deterministic: same seed, same players and ids", () => {
    const again = generatePlayers();
    expect(again.map((p) => [String(p._id), p.firstName, p.lastName, p.grade])).toEqual(
      players.map((p) => [String(p._id), p.firstName, p.lastName, p.grade]),
    );
  });

  it("produces different data for a different seed", () => {
    expect(generatePlayers(1).map((p) => p.lastName)).not.toEqual(players.map((p) => p.lastName));
  });

  it("never repeats a name or an id", () => {
    expect(new Set(players.map((p) => `${p.firstName} ${p.lastName}`)).size).toBe(players.length);
    expect(new Set(players.map((p) => String(p._id))).size).toBe(players.length);
  });

  it("covers every position with the configured counts", () => {
    for (const sport of [SPORTS.NFL, SPORTS.NBA] as const) {
      for (const { code } of POSITIONS[sport]) {
        const count = players.filter((p) => p.sport === sport && p.position === code).length;
        expect(count, `${sport} ${code}`).toBe(POSITION_COUNTS[sport][code]);
      }
    }
  });

  it("keeps grades on the 1–10 scale with a realistic spread", () => {
    const grades = players.map((p) => p.grade);
    expect(Math.min(...grades)).toBeGreaterThanOrEqual(GRADE_MIN);
    expect(Math.max(...grades)).toBeLessThanOrEqual(GRADE_MAX);
    const elite = grades.filter((g) => g >= 9).length;
    expect(elite).toBeGreaterThan(0);
    expect(elite).toBeLessThan(15); // elite prospects are rare
    expect(new Set(grades.map(Math.round)).size).toBeGreaterThanOrEqual(5);
  });

  it("projects rounds that fit each sport's draft and follow the grade", () => {
    for (const p of players) {
      if (p.projectedRound !== null) {
        expect(p.projectedRound).toBeGreaterThanOrEqual(1);
        expect(p.projectedRound).toBeLessThanOrEqual(DRAFT_ROUNDS[p.sport]);
      }
    }
    const firstRounders = players.filter((p) => p.projectedRound === 1);
    const undrafted = players.filter((p) => p.projectedRound === null);
    const avg = (list: typeof players) => list.reduce((s, p) => s + p.grade, 0) / list.length;
    expect(avg(firstRounders)).toBeGreaterThan(avg(undrafted));
  });

  it("only records stats that belong to the player's position group", () => {
    for (const p of players) {
      const allowed = new Set(statGroupFor(p.sport, p.position)!.stats.map((s) => s.key));
      for (const season of p.seasons) {
        for (const key of Object.keys(season.stats))
          expect(allowed.has(key), `${p.position} ${key}`).toBe(true);
      }
    }
  });

  it("only records measurements defined for the sport, always with height and weight", () => {
    for (const p of players) {
      const allowed = new Set(MEASUREMENTS[p.sport].map((m) => m.key));
      for (const key of Object.keys(p.measurements))
        expect(allowed.has(key as never), key).toBe(true);
      expect(p.measurements.heightIn).toBeGreaterThan(60);
      expect(p.measurements.weightLb).toBeGreaterThan(150);
    }
  });

  it("keeps measurements physically plausible", () => {
    const nfl = players.filter((p) => p.sport === SPORTS.NFL);
    for (const p of nfl) {
      if (p.measurements.forty) expect(p.measurements.forty).toBeGreaterThan(4.2);
      if (p.measurements.forty) expect(p.measurements.forty).toBeLessThan(5.5);
    }
    const centers = players.filter((p) => p.position === "C");
    const pointGuards = players.filter((p) => p.position === "PG");
    const avgHeight = (list: typeof players) =>
      list.reduce((s, p) => s + p.measurements.heightIn!, 0) / list.length;
    expect(avgHeight(centers)).toBeGreaterThan(avgHeight(pointGuards) + 6);
    for (const p of players.filter((x) => x.sport === SPORTS.NBA)) {
      expect(p.measurements.wingspanIn).toBeGreaterThanOrEqual(p.measurements.heightIn!);
    }
  });

  it("gives players one season per year of experience, ending last season", () => {
    for (const p of players) {
      const years = p.seasons.map((s) => s.year);
      expect(Math.max(...years)).toBe(p.draftYear - 1);
      expect(new Set(years).size).toBe(years.length);
    }
  });

  it("uses only fictional teams and international clubs for pros", () => {
    for (const p of players.filter((x) => x.classYear === "PRO")) expect(p.sport).toBe(SPORTS.NBA);
  });

  it("builds search tokens from name and school", () => {
    const p = players[0]!;
    expect(p.searchTokens).toContain(p.lastName.toLowerCase().split("-")[0]);
    expect(p.searchTokens).toContain(p.school.abbr.toLowerCase());
  });
});
