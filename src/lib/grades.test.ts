import { describe, expect, it } from "vitest";
import { formatGrade, gradeColorVar, gradeStep, gradeTier, isValidGrade } from "@/lib/grades";

describe("grade scale", () => {
  it("rounds averages to the nearest color step", () => {
    expect(gradeStep(7.4)).toBe(7);
    expect(gradeStep(7.5)).toBe(8);
  });

  it("clamps out-of-range and non-finite values", () => {
    expect(gradeStep(0)).toBe(1);
    expect(gradeStep(14)).toBe(10);
    expect(gradeStep(Number.NaN)).toBe(1);
  });

  it.each([
    [10, "Elite"],
    [9, "Elite"],
    [8.6, "Elite"],
    [8, "Starter"],
    [7, "Starter"],
    [6, "Rotation"],
    [5, "Rotation"],
    [4, "Fringe"],
    [3, "Fringe"],
    [2, "Reach"],
    [1, "Reach"],
  ])("grade %s is %s", (value, label) => {
    expect(gradeTier(value).label).toBe(label);
  });

  it("formats whole and fractional grades", () => {
    expect(formatGrade(7)).toBe("7");
    expect(formatGrade(7.25)).toBe("7.3");
  });

  it("validates the 1–10 range", () => {
    expect(isValidGrade(1)).toBe(true);
    expect(isValidGrade(10)).toBe(true);
    expect(isValidGrade(0.9)).toBe(false);
    expect(isValidGrade(10.1)).toBe(false);
    expect(isValidGrade("7")).toBe(false);
  });

  it("points charts at the theme token", () => {
    expect(gradeColorVar(6.6)).toBe("var(--color-grade-7)");
  });
});

describe("formatGrade precision", () => {
  it("can fix the decimals so columns read consistently", () => {
    expect(formatGrade(8, 1)).toBe("8.0");
    expect(formatGrade(7.94, 1)).toBe("7.9");
    expect(formatGrade(8)).toBe("8");
  });
});
