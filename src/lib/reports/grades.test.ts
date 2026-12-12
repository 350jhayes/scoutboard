import { describe, expect, it } from "vitest";
import { SKILLS, type SkillDef } from "@/lib/reports/config";
import {
  consensusGrade,
  invalidSkillKeys,
  isFullyGraded,
  isSkillGrade,
  overallGrade,
} from "@/lib/reports/grades";

const defs: SkillDef[] = [
  { key: "a", label: "A", description: "", weight: 2 },
  { key: "b", label: "B", description: "", weight: 1 },
  { key: "c", label: "C", description: "", weight: 1 },
];

describe("isSkillGrade", () => {
  it("accepts whole numbers from 1 to 10 only", () => {
    expect([1, 5, 10].every(isSkillGrade)).toBe(true);
    expect([0, 11, 7.5, Number.NaN, "7", null].some(isSkillGrade)).toBe(false);
  });
});

describe("overallGrade", () => {
  it("is the weighted average to one decimal", () => {
    // (8*2 + 6 + 5) / 4 = 6.75 → 6.8
    expect(
      overallGrade(defs, [
        { key: "a", grade: 8 },
        { key: "b", grade: 6 },
        { key: "c", grade: 5 },
      ]),
    ).toBe(6.8);
  });

  it("averages only the graded skills (a running grade for drafts)", () => {
    expect(overallGrade(defs, [{ key: "b", grade: 4 }])).toBe(4);
    expect(
      overallGrade(defs, [
        { key: "a", grade: 9 },
        { key: "b", grade: 6 },
      ]),
    ).toBe(8);
  });

  it("is null when nothing is graded", () => {
    expect(overallGrade(defs, [])).toBeNull();
  });

  it("ignores unknown keys and invalid grades", () => {
    expect(
      overallGrade(defs, [
        { key: "a", grade: 7 },
        { key: "zzz", grade: 1 },
        { key: "b", grade: 12 },
      ]),
    ).toBe(7);
  });

  it("stays within 1–10 for every position group", () => {
    for (const group of Object.values(SKILLS)) {
      expect(
        overallGrade(
          group,
          group.map((s) => ({ key: s.key, grade: 1 })),
        ),
      ).toBe(1);
      expect(
        overallGrade(
          group,
          group.map((s) => ({ key: s.key, grade: 10 })),
        ),
      ).toBe(10);
    }
  });
});

describe("isFullyGraded / invalidSkillKeys", () => {
  it("requires every skill", () => {
    const all = defs.map((d) => ({ key: d.key, grade: 5 }));
    expect(isFullyGraded(defs, all)).toBe(true);
    expect(isFullyGraded(defs, all.slice(1))).toBe(false);
  });

  it("flags unknown and duplicate keys", () => {
    expect(
      invalidSkillKeys(defs, [
        { key: "a", grade: 5 },
        { key: "a", grade: 6 },
        { key: "arm", grade: 5 },
      ]),
    ).toEqual(["a", "arm"]);
    expect(invalidSkillKeys(defs, [{ key: "c", grade: 1 }])).toEqual([]);
  });
});

describe("consensusGrade", () => {
  it("is the mean of approved overall grades, to one decimal", () => {
    expect(consensusGrade([7.2, 8.1, 6.4])).toBe(7.2);
    expect(consensusGrade([7.25, 7.3])).toBe(7.3);
  });

  it("falls back to the baseline grade with no approved reports", () => {
    expect(consensusGrade([], 6.5)).toBe(6.5);
    expect(consensusGrade([])).toBeNull();
  });

  it("ignores the baseline once reports exist", () => {
    expect(consensusGrade([9], 3)).toBe(9);
  });
});

describe("SKILLS config", () => {
  it("has unique keys and positive weights in every group", () => {
    for (const [group, skills] of Object.entries(SKILLS)) {
      expect(new Set(skills.map((s) => s.key)).size, group).toBe(skills.length);
      expect(
        skills.every((s) => s.weight > 0),
        group,
      ).toBe(true);
    }
  });
});
