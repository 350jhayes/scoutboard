import { GRADE_MAX, GRADE_MIN } from "@/lib/grades";
import type { SkillDef } from "@/lib/reports/config";

export type SkillGrade = { key: string; grade: number };

/** Skill grades are whole numbers on the shared 1–10 scale. */
export function isSkillGrade(value: unknown): value is number {
  return (
    Number.isInteger(value) && (value as number) >= GRADE_MIN && (value as number) <= GRADE_MAX
  );
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

/**
 * Weighted average of the graded skills, to one decimal. Ungraded skills are left out, so
 * a half-finished draft still shows a running grade; `null` when nothing is graded yet.
 * Grades for keys not in `defs` are ignored.
 */
export function overallGrade(
  defs: readonly SkillDef[],
  skills: readonly SkillGrade[],
): number | null {
  let total = 0;
  let weight = 0;
  for (const def of defs) {
    const grade = skills.find((s) => s.key === def.key)?.grade;
    if (grade === undefined || !isSkillGrade(grade)) continue;
    total += grade * def.weight;
    weight += def.weight;
  }
  return weight === 0 ? null : round1(total / weight);
}

/** Every skill in `defs` has a valid grade. Required to submit. */
export function isFullyGraded(defs: readonly SkillDef[], skills: readonly SkillGrade[]): boolean {
  return defs.every((def) => isSkillGrade(skills.find((s) => s.key === def.key)?.grade));
}

/** Skill keys that don't belong to this position, or appear twice. */
export function invalidSkillKeys(
  defs: readonly SkillDef[],
  skills: readonly SkillGrade[],
): string[] {
  const allowed = new Set(defs.map((d) => d.key));
  const seen = new Set<string>();
  const bad: string[] = [];
  for (const { key } of skills) {
    if (!allowed.has(key) || seen.has(key)) bad.push(key);
    seen.add(key);
  }
  return bad;
}

/**
 * A player's consensus grade: the mean of their approved reports' overall grades, to one
 * decimal. With no approved reports it falls back to the baseline (pre-report board) grade.
 */
export function consensusGrade(
  approvedOveralls: readonly number[],
  baseline: number | null = null,
): number | null {
  const grades = approvedOveralls.filter((g) => Number.isFinite(g));
  if (grades.length === 0) return baseline;
  return round1(grades.reduce((sum, g) => sum + g, 0) / grades.length);
}
