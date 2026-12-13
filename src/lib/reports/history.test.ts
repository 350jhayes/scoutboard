import { describe, expect, it } from "vitest";
import { skillsFor } from "@/lib/reports/config";
import { describeChanges, type ReportSnapshot } from "@/lib/reports/history";
import { SPORTS } from "@/lib/sport";

const defs = skillsFor(SPORTS.NFL, "QB");
const base: ReportSnapshot = {
  skills: [
    { key: "arm", grade: 7 },
    { key: "accuracy", grade: 6 },
  ],
  overall: 6.4,
  strengths: ["Release"],
  weaknesses: ["Footwork"],
  summary: "Summary",
  comparisonPlayerId: null,
  comparisonNote: "",
};

describe("describeChanges", () => {
  it("is empty when nothing changed", () => {
    expect(describeChanges(defs, base, { ...base })).toEqual([]);
  });

  it("names changed, added and removed skill grades in config order", () => {
    const after = {
      ...base,
      skills: [
        { key: "accuracy", grade: 8 },
        { key: "mobility", grade: 5 },
      ],
    };
    expect(describeChanges(defs, base, after)).toEqual([
      "Arm strength 7 → –",
      "Accuracy 6 → 8",
      "Mobility – → 5",
    ]);
  });

  it("names text sections and the comparison", () => {
    const after = {
      ...base,
      strengths: ["Release", "Toughness"],
      summary: "New summary",
      comparisonNote: "Similar frame",
    };
    expect(describeChanges(defs, base, after)).toEqual([
      "Strengths",
      "Summary",
      "Player comparison",
    ]);
  });
});
