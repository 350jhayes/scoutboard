import { describe, expect, it } from "vitest";
import {
  formatHeight,
  formatMeasurement,
  formatRound,
  formatStat,
  fullName,
} from "@/lib/players/format";

describe("formatHeight", () => {
  it.each([
    [75, `6'3"`],
    [72, `6'0"`],
    [84.5, `7'0½"`],
    [74.375, `6'2⅜"`],
    [71.75, `5'11¾"`],
    [71.97, `6'0"`], // rounds to the nearest eighth, carrying into the next foot
  ])("%s in → %s", (inches, expected) => {
    expect(formatHeight(inches)).toBe(expected);
  });
});

describe("formatMeasurement", () => {
  it("formats each kind of measurement", () => {
    expect(formatMeasurement(4.4, "seconds")).toBe("4.40s");
    expect(formatMeasurement(32.125, "inches")).toBe(`32⅛"`);
    expect(formatMeasurement(9.75, "inches")).toBe(`9¾"`);
    expect(formatMeasurement(214.6, "lbs")).toBe("215 lb");
    expect(formatMeasurement(80, "height")).toBe(`6'8"`);
  });

  it("shows a dash for missing values", () => {
    expect(formatMeasurement(undefined, "seconds")).toBe("–");
    expect(formatMeasurement(null, "lbs")).toBe("–");
  });
});

describe("formatStat", () => {
  it("formats counts, decimals and percentages", () => {
    expect(formatStat(3849, "int")).toBe("3,849");
    expect(formatStat(5.06, "dec1")).toBe("5.1");
    expect(formatStat(61.84, "pct")).toBe("61.8%");
    expect(formatStat(undefined, "int")).toBe("–");
  });
});

describe("misc", () => {
  it("formats names and rounds", () => {
    expect(fullName({ firstName: "Dana", lastName: "Reyes" })).toBe("Dana Reyes");
    expect(formatRound(1)).toBe("Rd 1");
    expect(formatRound(null)).toBe("Undrafted");
  });
});
