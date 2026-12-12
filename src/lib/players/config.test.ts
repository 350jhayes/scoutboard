import { describe, expect, it } from "vitest";
import {
  ALL_POSITION_CODES,
  KEY_MEASUREMENTS,
  LIST_MEASUREMENT,
  MEASUREMENTS,
  POSITIONS,
  STAT_GROUPS,
  isPositionFor,
  measurementDef,
  statGroupFor,
} from "@/lib/players/config";
import { SPORTS, SPORT_VALUES } from "@/lib/sport";

describe("player config", () => {
  it("defines positions for every sport, with unique codes per sport", () => {
    for (const sport of SPORT_VALUES) {
      const codes = POSITIONS[sport].map((p) => p.code);
      expect(codes.length).toBeGreaterThan(0);
      expect(new Set(codes).size).toBe(codes.length);
    }
  });

  it("keeps positions sport-specific", () => {
    expect(isPositionFor(SPORTS.NFL, "QB")).toBe(true);
    expect(isPositionFor(SPORTS.NBA, "QB")).toBe(false);
    expect(isPositionFor(SPORTS.NBA, "C")).toBe(true);
    expect(isPositionFor(SPORTS.NFL, "C")).toBe(false);
  });

  it("collects every position code for model enums", () => {
    expect(ALL_POSITION_CODES).toEqual(expect.arrayContaining(["QB", "EDGE", "PG", "C"]));
  });

  it("gives every stat group a key stat it actually tracks, and unique stat keys", () => {
    for (const [name, group] of Object.entries(STAT_GROUPS)) {
      const keys = group.stats.map((s) => s.key);
      expect(keys, name).toContain(group.keyStat);
      expect(new Set(keys).size, name).toBe(keys.length);
    }
  });

  it("maps every position to a stat group", () => {
    for (const sport of SPORT_VALUES) {
      for (const p of POSITIONS[sport]) expect(statGroupFor(sport, p.code), p.code).not.toBeNull();
    }
    expect(statGroupFor(SPORTS.NBA, "QB")).toBeNull();
  });

  it("only highlights measurements the sport actually records", () => {
    for (const sport of SPORT_VALUES) {
      for (const key of KEY_MEASUREMENTS[sport])
        expect(measurementDef(sport, key), key).toBeDefined();
      expect(measurementDef(sport, LIST_MEASUREMENT[sport])).toBeDefined();
      expect(MEASUREMENTS[sport].map((m) => m.key)).toEqual(
        expect.arrayContaining(["heightIn", "weightLb"]),
      );
    }
  });

  it("marks timed drills as lower-is-better", () => {
    expect(measurementDef(SPORTS.NFL, "forty")?.lowerIsBetter).toBe(true);
    expect(measurementDef(SPORTS.NFL, "vertical")?.lowerIsBetter).toBeFalsy();
  });
});
