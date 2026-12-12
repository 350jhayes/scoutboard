import { z } from "zod";
import { GRADE_MAX, GRADE_MIN } from "@/lib/grades";
import { REPORT_LIMITS } from "@/lib/reports/config";
import { objectIdSchema } from "@/lib/validation/ids";

/**
 * Request bodies for the reports API. Shape only: whether the skill keys fit the player's
 * position, and whether a report is complete enough to submit, are checked against the
 * player and the workflow (lib/reports/workflow.ts).
 */

const L = REPORT_LIMITS;

const listItem = z.string().trim().min(1, "Can't be empty").max(L.listItemLength);

export const skillGradeSchema = z.object({
  key: z.string().min(1).max(30),
  grade: z.number().int("Whole grades only").min(GRADE_MIN).max(GRADE_MAX),
});

export const reportContentSchema = z.object({
  skills: z.array(skillGradeSchema).max(10),
  strengths: z.array(listItem).max(L.listItems, `At most ${L.listItems}`),
  weaknesses: z.array(listItem).max(L.listItems, `At most ${L.listItems}`),
  summary: z.string().trim().max(L.summaryMax),
  comparisonPlayerId: objectIdSchema.nullable(),
  comparisonNote: z.string().trim().max(L.comparisonNoteMax),
});

export type ReportContent = z.infer<typeof reportContentSchema>;

export const createReportSchema = reportContentSchema.extend({ playerId: objectIdSchema });
export type CreateReportInput = z.infer<typeof createReportSchema>;

/**
 * `version` is the version the client last saw. A stale version is a 409, so two tabs (or
 * an edit racing a review) can't silently overwrite each other.
 */
export const updateReportSchema = reportContentSchema.extend({
  version: z.number().int().min(1),
});
export type UpdateReportInput = z.infer<typeof updateReportSchema>;

export const transitionSchema = z.object({
  version: z.number().int().min(1),
  comment: z.string().trim().max(L.reviewCommentMax).optional(),
});
export type TransitionInput = z.infer<typeof transitionSchema>;

export const EMPTY_REPORT_CONTENT: ReportContent = {
  skills: [],
  strengths: [],
  weaknesses: [],
  summary: "",
  comparisonPlayerId: null,
  comparisonNote: "",
};
