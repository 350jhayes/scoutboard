import { describe, expect, it } from "vitest";
import { buildSearchTokens, searchTermRegexes, tokenize } from "@/lib/players/search";

describe("search tokens", () => {
  it("lowercases, strips accents and splits hyphenated names", () => {
    expect(tokenize("José Sandoval-Reyes")).toEqual(["jose", "sandoval", "reyes"]);
  });

  it("dedupes tokens from name and school", () => {
    expect(buildSearchTokens(["Cascade", "Hart", "Cascade State", "CAS"])).toEqual([
      "cascade",
      "hart",
      "state",
      "cas",
    ]);
  });

  it("turns a query into anchored prefix regexes", () => {
    const [first, second] = searchTermRegexes("Dav  SMI");
    expect(first?.source).toBe("^dav");
    expect(second?.source).toBe("^smi");
  });

  it("treats regex characters as separators, so input can't inject a pattern", () => {
    expect(searchTermRegexes("a.*(b").map((r) => r.source)).toEqual(["^a", "^b"]);
    expect(searchTermRegexes("$where").map((r) => r.source)).toEqual(["^where"]);
  });

  it("caps the number of terms", () => {
    expect(searchTermRegexes("a b c d e f g")).toHaveLength(5);
  });

  it("returns nothing for an empty query", () => {
    expect(searchTermRegexes("   ")).toEqual([]);
  });
});
