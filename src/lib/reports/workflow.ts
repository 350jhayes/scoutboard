import { PERMISSIONS, can, type Permission, type Role } from "@/lib/auth/roles";
import { REPORT_LIMITS, skillsFor } from "@/lib/reports/config";
import { isFullyGraded, type SkillGrade } from "@/lib/reports/grades";
import {
  REPORT_ACTIONS,
  REPORT_STATUSES,
  type ReportAction,
  type ReportStatus,
} from "@/lib/reports/status";
import type { Sport } from "@/lib/sport";

/**
 * The report workflow as a pure state machine:
 *
 *   draft ──submit──▶ pending ──approve──▶ approved
 *     ▲                  │
 *     └──revise── rejected ◀──reject──┘
 *
 * The API, the report page (which buttons to show) and the tests all use these functions,
 * so the rules exist in exactly one place. No database access here.
 */

export type WorkflowAction = Exclude<ReportAction, "create">;

export type WorkflowActor = { id: string; role: Role };

export type WorkflowReport = {
  authorId: string;
  status: ReportStatus;
  sport: Sport;
  position: string;
  skills: readonly SkillGrade[];
  strengths: readonly string[];
  weaknesses: readonly string[];
  summary: string;
};

type Rule = {
  from: readonly ReportStatus[];
  to: ReportStatus;
  permission: Permission;
  /** author: only the report's author. reviewer: anyone permitted *except* the author. */
  actor: "author" | "reviewer";
};

export const WORKFLOW: Record<WorkflowAction, Rule> = {
  [REPORT_ACTIONS.EDIT]: {
    from: [REPORT_STATUSES.DRAFT],
    to: REPORT_STATUSES.DRAFT,
    permission: PERMISSIONS.REPORTS_CREATE,
    actor: "author",
  },
  [REPORT_ACTIONS.SUBMIT]: {
    from: [REPORT_STATUSES.DRAFT],
    to: REPORT_STATUSES.PENDING,
    permission: PERMISSIONS.REPORTS_SUBMIT,
    actor: "author",
  },
  [REPORT_ACTIONS.APPROVE]: {
    from: [REPORT_STATUSES.PENDING],
    to: REPORT_STATUSES.APPROVED,
    permission: PERMISSIONS.REPORTS_REVIEW,
    actor: "reviewer",
  },
  [REPORT_ACTIONS.REJECT]: {
    from: [REPORT_STATUSES.PENDING],
    to: REPORT_STATUSES.REJECTED,
    permission: PERMISSIONS.REPORTS_REVIEW,
    actor: "reviewer",
  },
  [REPORT_ACTIONS.REVISE]: {
    from: [REPORT_STATUSES.REJECTED],
    to: REPORT_STATUSES.DRAFT,
    permission: PERMISSIONS.REPORTS_CREATE,
    actor: "author",
  },
};

export type DenyReason =
  "FORBIDDEN" | "NOT_AUTHOR" | "SELF_REVIEW" | "INVALID_STATE" | "INCOMPLETE" | "COMMENT_REQUIRED";

export type Decision =
  | { ok: true; to: ReportStatus }
  | { ok: false; reason: DenyReason; message: string; issues?: string[] };

const deny = (reason: DenyReason, message: string, issues?: string[]): Decision => ({
  ok: false,
  reason,
  message,
  ...(issues ? { issues } : {}),
});

/**
 * Who may do what, in which state. Ignores the request's content (comment, completeness),
 * so the UI can use it to decide which buttons to show.
 */
export function authorize(
  action: WorkflowAction,
  actor: WorkflowActor,
  report: Pick<WorkflowReport, "authorId" | "status">,
): Decision {
  const rule = WORKFLOW[action];
  if (!can(actor.role, rule.permission)) {
    return deny("FORBIDDEN", "You don't have permission to do that");
  }
  const isAuthor = actor.id === report.authorId;
  if (rule.actor === "author" && !isAuthor) {
    return deny("NOT_AUTHOR", "Only the report's author can do that");
  }
  if (rule.actor === "reviewer" && isAuthor) {
    return deny("SELF_REVIEW", "You can't review your own report");
  }
  if (!rule.from.includes(report.status)) {
    return deny("INVALID_STATE", `Can't ${action} a report that is ${report.status}`);
  }
  return { ok: true, to: rule.to };
}

/** What's still missing before a report can be submitted (empty = ready). */
export function submitIssues(report: WorkflowReport): string[] {
  const issues: string[] = [];
  if (!isFullyGraded(skillsFor(report.sport, report.position), report.skills)) {
    issues.push("Grade every skill");
  }
  if (report.strengths.length === 0) issues.push("Add at least one strength");
  if (report.weaknesses.length === 0) issues.push("Add at least one weakness");
  if (report.summary.trim().length < REPORT_LIMITS.summaryMinToSubmit) {
    issues.push(`Write a summary of at least ${REPORT_LIMITS.summaryMinToSubmit} characters`);
  }
  return issues;
}

/** Full check for a transition: authorization, then the action's own requirements. */
export function decide(
  action: WorkflowAction,
  actor: WorkflowActor,
  report: WorkflowReport,
  input: { comment?: string } = {},
): Decision {
  const allowed = authorize(action, actor, report);
  if (!allowed.ok) return allowed;

  if (action === REPORT_ACTIONS.SUBMIT) {
    const issues = submitIssues(report);
    if (issues.length) return deny("INCOMPLETE", "The report isn't ready to submit", issues);
  }
  if (
    action === REPORT_ACTIONS.REJECT &&
    (input.comment ?? "").trim().length < REPORT_LIMITS.reviewCommentMin
  ) {
    return deny(
      "COMMENT_REQUIRED",
      `Explain the rejection in at least ${REPORT_LIMITS.reviewCommentMin} characters`,
    );
  }
  return allowed;
}

/** Actions this user could take on this report right now (for showing buttons). */
export function availableActions(
  actor: WorkflowActor,
  report: Pick<WorkflowReport, "authorId" | "status">,
): WorkflowAction[] {
  return (Object.keys(WORKFLOW) as WorkflowAction[]).filter(
    (action) => authorize(action, actor, report).ok,
  );
}
