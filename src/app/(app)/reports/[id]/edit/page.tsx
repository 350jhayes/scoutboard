import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/app/(app)/PageHeader";
import { ReportForm } from "@/components/reports/ReportForm";
import { PERMISSIONS } from "@/lib/auth/roles";
import { requirePermission } from "@/lib/auth/session";
import { getReport } from "@/lib/reports/queries";
import { REPORT_ACTIONS } from "@/lib/reports/status";
import { authorize } from "@/lib/reports/workflow";

export const metadata: Metadata = { title: "Edit report" };

export default async function EditReportPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission(PERMISSIONS.REPORTS_CREATE);
  const { id } = await params;
  const report = await getReport(user, id);
  if (!report || !report.player) notFound();
  // Only the author edits, and only drafts. Anyone else lands on the read-only view.
  if (!authorize(REPORT_ACTIONS.EDIT, user, report).ok) redirect(`/reports/${id}`);

  return (
    <>
      <Link
        href={`/reports/${id}`}
        className="mb-3 inline-flex text-sm text-fg-muted hover:text-fg"
      >
        ← Back to report
      </Link>
      <PageHeader
        title={`Edit report: ${report.playerName}`}
        description="Draft · only visible to you"
      />
      <ReportForm player={report.player} report={report} />
    </>
  );
}
