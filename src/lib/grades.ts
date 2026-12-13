/**
 * The single 1–10 grade scale. Tables, reports, boards and charts all use these helpers,
 * so a "7" is always the same color and label.
 */
export const GRADE_MIN = 1;
export const GRADE_MAX = 10;

export type GradeStep = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;

export type GradeTier = {
  key: "elite" | "starter" | "rotation" | "fringe" | "reach";
  label: string;
};

const TIERS: ReadonlyArray<{ min: number; tier: GradeTier }> = [
  { min: 9, tier: { key: "elite", label: "Elite" } },
  { min: 7, tier: { key: "starter", label: "Starter" } },
  { min: 5, tier: { key: "rotation", label: "Rotation" } },
  { min: 3, tier: { key: "fringe", label: "Fringe" } },
  { min: GRADE_MIN, tier: { key: "reach", label: "Reach" } },
];

export function isValidGrade(value: unknown): value is number {
  return (
    typeof value === "number" && Number.isFinite(value) && value >= GRADE_MIN && value <= GRADE_MAX
  );
}

/** Rounds any grade (e.g. a 7.4 average) to its color step, clamped to 1–10. */
export function gradeStep(value: number): GradeStep {
  if (!Number.isFinite(value)) return GRADE_MIN;
  return Math.min(GRADE_MAX, Math.max(GRADE_MIN, Math.round(value))) as GradeStep;
}

export function gradeTier(value: number): GradeTier {
  const step = gradeStep(value);
  // TIERS ends at GRADE_MIN, so a match always exists.
  return (TIERS.find((t) => step >= t.min) ?? TIERS[TIERS.length - 1]!).tier;
}

/**
 * Whole grades show as "7", averages as "7.4". Pass `precision` to fix the decimals, e.g.
 * consensus grades always use 1 so a column reads 8.0, 7.9 rather than 8, 7.9.
 */
export function formatGrade(value: number, precision?: number): string {
  if (precision !== undefined) return value.toFixed(precision);
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

/** Averaged grades (a player's consensus, a report's overall) always show one decimal. */
export const CONSENSUS_PRECISION = 1;

/** CSS color for charts (Recharts fills/strokes): reads the theme token. */
export function gradeColorVar(value: number): string {
  return `var(--color-grade-${gradeStep(value)})`;
}

/** Full class names, written out so Tailwind can see them at build time. */
export const GRADE_CHIP_CLASSES: Record<GradeStep, string> = {
  1: "bg-grade-1",
  2: "bg-grade-2",
  3: "bg-grade-3",
  4: "bg-grade-4",
  5: "bg-grade-5",
  6: "bg-grade-6",
  7: "bg-grade-7",
  8: "bg-grade-8",
  9: "bg-grade-9",
  10: "bg-grade-10",
};
