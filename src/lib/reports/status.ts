/**
 * Report workflow states. Plain module (no server-only imports) so client components,
 * server components, models and schemas can all share it.
 */
export const REPORT_STATUSES = {
  DRAFT: "draft",
  PENDING: "pending",
  APPROVED: "approved",
  REJECTED: "rejected",
} as const;

export type ReportStatus = (typeof REPORT_STATUSES)[keyof typeof REPORT_STATUSES];
export const REPORT_STATUS_VALUES = Object.values(REPORT_STATUSES) as [
  ReportStatus,
  ...ReportStatus[],
];

export const REPORT_STATUS_LABELS: Record<ReportStatus, string> = {
  draft: "Draft",
  pending: "Pending review",
  approved: "Approved",
  rejected: "Rejected",
};

/** Badge tone per status (see components/ui/Badge). */
export const REPORT_STATUS_TONES = {
  draft: "neutral",
  pending: "warning",
  approved: "success",
  rejected: "danger",
} as const satisfies Record<ReportStatus, string>;

/** Everything that can happen to a report. Each one writes a revision. */
export const REPORT_ACTIONS = {
  CREATE: "create",
  EDIT: "edit",
  SUBMIT: "submit",
  APPROVE: "approve",
  REJECT: "reject",
  REVISE: "revise",
} as const;

export type ReportAction = (typeof REPORT_ACTIONS)[keyof typeof REPORT_ACTIONS];
export const REPORT_ACTION_VALUES = Object.values(REPORT_ACTIONS) as [
  ReportAction,
  ...ReportAction[],
];

/** Past tense, for timelines: "Morgan Reyes approved". */
export const REPORT_ACTION_LABELS: Record<ReportAction, string> = {
  create: "created",
  edit: "edited",
  submit: "submitted for review",
  approve: "approved",
  reject: "rejected",
  revise: "reopened for revision",
};
