import { Badge } from "@/components/ui/Badge";
import { REPORT_STATUS_LABELS, REPORT_STATUS_TONES, type ReportStatus } from "@/lib/reports/status";

/** The one way a report's workflow status is shown. */
export function ReportStatusBadge({ status }: { status: ReportStatus }) {
  return <Badge tone={REPORT_STATUS_TONES[status]}>{REPORT_STATUS_LABELS[status]}</Badge>;
}
