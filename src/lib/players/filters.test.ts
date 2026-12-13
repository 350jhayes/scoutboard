import { describe, expect, it } from "vitest";
import {
  defaultDirFor,
  filtersToSearchParams,
  hasActiveFilters,
  parsePlayerQuery,
  playerApiQuerySchema,
  toFilters,
} from "@/lib/players/filters";
import { SPORTS } from "@/lib/sport";

describe("parsePlayerQuery (lenient, for pages)", () => {
  it("parses and coerces valid params", () => {
    expect(
      parsePlayerQuery({
        q: " dav ",
        pos: "qb",
        class: "SR",
        round: "2",
        minGrade: "7",
        sort: "height",
        dir: "asc",
        page: "3",
      }),
    ).toEqual({
      q: "dav",
      pos: "QB",
      class: "SR",
      round: 2,
      minGrade: 7,
      sort: "height",
      dir: "asc",
      page: 3,
    });
  });

  it("ignores invalid params instead of failing", () => {
    expect(
      parsePlayerQuery({
        round: "99",
        minGrade: "eleven",
        sort: "salary",
        page: "-1",
        class: "XX",
      }),
    ).toEqual({});
  });

  it("uses the first value of repeated params", () => {
    expect(parsePlayerQuery({ pos: ["WR", "TE"] })).toEqual({ pos: "WR" });
  });
});

describe("toFilters", () => {
  it("applies defaults: grade, best first, page 1", () => {
    expect(toFilters({}, SPORTS.NFL)).toMatchObject({
      sport: "nfl",
      sort: "grade",
      dir: "desc",
      page: 1,
    });
  });

  it("drops a position that doesn't belong to the sport", () => {
    expect(toFilters({ pos: "QB" }, SPORTS.NBA).position).toBeUndefined();
    expect(toFilters({ pos: "QB" }, SPORTS.NFL).position).toBe("QB");
  });

  it("drops a round the sport's draft doesn't have", () => {
    expect(toFilters({ round: 5 }, SPORTS.NBA).round).toBeUndefined();
    expect(toFilters({ round: 2 }, SPORTS.NBA).round).toBe(2);
  });
});

describe("defaultDirFor", () => {
  it("sorts best first", () => {
    expect(defaultDirFor("grade", SPORTS.NFL)).toBe("desc");
    expect(defaultDirFor("measure", SPORTS.NFL)).toBe("asc"); // 40 time: lower is better
    expect(defaultDirFor("measure", SPORTS.NBA)).toBe("desc"); // wingspan: longer is better
    expect(defaultDirFor("name", SPORTS.NBA)).toBe("asc");
  });
});

describe("filtersToSearchParams", () => {
  it("round-trips through the URL", () => {
    const filters = toFilters(
      { q: "dav", pos: "WR", round: 3, sort: "height", dir: "asc", page: 2 },
      SPORTS.NFL,
    );
    const params = filtersToSearchParams(filters);
    expect(toFilters(parsePlayerQuery(Object.fromEntries(params)), SPORTS.NFL)).toEqual(filters);
  });

  it("leaves defaults out so URLs stay short", () => {
    expect(filtersToSearchParams(toFilters({}, SPORTS.NFL)).toString()).toBe("");
  });

  it("applies overrides, e.g. a new page", () => {
    expect(filtersToSearchParams(toFilters({}, SPORTS.NFL), { page: 4 }).toString()).toBe("page=4");
  });
});

describe("playerApiQuerySchema (strict, for the API)", () => {
  it("rejects a position from the wrong sport", () => {
    expect(playerApiQuerySchema.safeParse({ sport: "nba", pos: "QB" }).success).toBe(false);
    expect(playerApiQuerySchema.safeParse({ sport: "nba", pos: "PG" }).success).toBe(true);
  });

  it("caps the page size", () => {
    expect(playerApiQuerySchema.safeParse({ limit: "51" }).success).toBe(false);
  });
});

describe("hasActiveFilters", () => {
  it("ignores sort and page", () => {
    expect(hasActiveFilters(toFilters({ sort: "name", page: 3 }, SPORTS.NFL))).toBe(false);
    expect(hasActiveFilters(toFilters({ minGrade: 7 }, SPORTS.NFL))).toBe(true);
  });
});
