/**
 * Audit log action names. Plain module so pages and tests can share it with the model.
 * Every report workflow transition is audited; approvals and rejections are required to be.
 */
export const AUDIT_ACTIONS = {
  REPORT_SUBMIT: "report.submit",
  REPORT_APPROVE: "report.approve",
  REPORT_REJECT: "report.reject",
  REPORT_REVISE: "report.revise",
} as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[keyof typeof AUDIT_ACTIONS];
export const AUDIT_ACTION_VALUES = Object.values(AUDIT_ACTIONS) as [AuditAction, ...AuditAction[]];

export const AUDIT_TARGETS = { REPORT: "report" } as const;
export type AuditTarget = (typeof AUDIT_TARGETS)[keyof typeof AUDIT_TARGETS];
