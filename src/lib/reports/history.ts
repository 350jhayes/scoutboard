import type { SkillDef } from "@/lib/reports/config";
import type { SkillGrade } from "@/lib/reports/grades";

/** The content saved with each revision. */
export type ReportSnapshot = {
  skills: readonly SkillGrade[];
  overall: number | null;
  strengths: readonly string[];
  weaknesses: readonly string[];
  summary: string;
  comparisonPlayerId: string | null;
  comparisonNote: string;
};

const sameList = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((item, i) => item === b[i]);

/**
 * Human-readable list of what changed between two revisions, for the history timeline:
 * e.g. ["Accuracy 6 → 7", "Strengths", "Summary"].
 */
export function describeChanges(
  defs: readonly SkillDef[],
  before: ReportSnapshot,
  after: ReportSnapshot,
): string[] {
  const changes: string[] = [];
  for (const def of defs) {
    const from = before.skills.find((s) => s.key === def.key)?.grade;
    const to = after.skills.find((s) => s.key === def.key)?.grade;
    if (from === to) continue;
    changes.push(`${def.label} ${from ?? "–"} → ${to ?? "–"}`);
  }
  if (!sameList(before.strengths, after.strengths)) changes.push("Strengths");
  if (!sameList(before.weaknesses, after.weaknesses)) changes.push("Weaknesses");
  if (before.summary !== after.summary) changes.push("Summary");
  if (
    before.comparisonPlayerId !== after.comparisonPlayerId ||
    before.comparisonNote !== after.comparisonNote
  ) {
    changes.push("Player comparison");
  }
  return changes;
}
