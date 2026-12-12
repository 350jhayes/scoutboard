import { PERMISSIONS, can, type Role } from "@/lib/auth/roles";
import { REPORT_STATUSES, type ReportStatus } from "@/lib/reports/status";

/**
 * Who can read which reports:
 *   - authors always see their own reports, drafts included
 *   - drafts are private to their author
 *   - reports:read:all sees every submitted report (pending, approved, rejected)
 *   - reports:read:approved sees approved reports only
 *
 * The same rule is used as a database filter (lists) and as a check (single reads), so a
 * report that never appears in a list can't be opened by guessing its id either.
 */

export type Viewer = { id: string; role: Role };

/** Statuses a viewer can read on reports they didn't write. */
export function visibleStatuses(role: Role): ReportStatus[] {
  if (can(role, PERMISSIONS.REPORTS_READ_ALL)) {
    return [REPORT_STATUSES.PENDING, REPORT_STATUSES.APPROVED, REPORT_STATUSES.REJECTED];
  }
  if (can(role, PERMISSIONS.REPORTS_READ_APPROVED)) return [REPORT_STATUSES.APPROVED];
  return [];
}

export function canViewReport(
  viewer: Viewer,
  report: { authorId: string; status: ReportStatus },
): boolean {
  return report.authorId === viewer.id || visibleStatuses(viewer.role).includes(report.status);
}

/** Can this viewer open the reports area at all? */
export function canReadReports(role: Role): boolean {
  return visibleStatuses(role).length > 0 || can(role, PERMISSIONS.REPORTS_CREATE);
}

/**
 * Mongo filter matching exactly the reports `canViewReport` allows. Pass the author id as
 * an ObjectId for aggregation pipelines, which (unlike find) don't cast strings.
 */
export function visibilityFilter(
  viewer: Viewer,
  authorId: unknown = viewer.id,
): Record<string, unknown> {
  return {
    $or: [{ author: authorId }, { status: { $in: visibleStatuses(viewer.role) } }],
  };
}
