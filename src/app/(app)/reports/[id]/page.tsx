import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { CSSProperties } from "react";
import { cache } from "react";
import { ReportActionsClient } from "@/app/(app)/reports/[id]/ReportActionsClient";
import { ReportComparison } from "@/app/(app)/reports/[id]/ReportComparison";
import { ReportTimeline } from "@/app/(app)/reports/[id]/ReportTimeline";
import { ReportStatusBadge } from "@/components/reports/ReportStatusBadge";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { GradeChip } from "@/components/ui/GradeChip";
import { PERMISSIONS } from "@/lib/auth/roles";
import { requirePermission } from "@/lib/auth/session";
import { formatDateTime } from "@/lib/dates";
import { CONSENSUS_PRECISION, GRADE_CHIP_CLASSES, gradeStep, gradeTier } from "@/lib/grades";
import { positionDef } from "@/lib/players/config";
import { cn } from "@/lib/cn";
import { skillsFor } from "@/lib/reports/config";
import { getReport, getReportHistory } from "@/lib/reports/queries";
import { REPORT_STATUSES } from "@/lib/reports/status";
import { availableActions, submitIssues } from "@/lib/reports/workflow";
import { SPORT_LABELS } from "@/lib/sport";

type Props = { params: Promise<{ id: string }> };

const load = cache(async (id: string) => {
  const user = await requirePermission(PERMISSIONS.REPORTS_READ_APPROVED);
  return { user, report: await getReport(user, id) };
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { report } = await load((await params).id);
  return { title: report ? `Report: ${report.playerName}` : "Report not found" };
}

export default async function ReportPage({ params }: Props) {
  const { id } = await params;
  const { user, report } = await load(id);
  if (!report) notFound();
  const history = (await getReportHistory(user, id)) ?? [];
  const defs = skillsFor(report.sport, report.position);
  const actions = availableActions(user, report);
  const now = new Date().toISOString();
  const teamStyle = report.player
    ? ({ "--team": report.player.school.primaryColor } as CSSProperties)
    : undefined;

  return (
    <div className="space-y-4">
      <Link href="/reports" className="inline-flex text-sm text-fg-muted hover:text-fg">
        ← All reports
      </Link>

      <section
        aria-labelledby="report-title"
        style={teamStyle}
        className="overflow-hidden rounded-lg border border-line bg-surface"
      >
        <div aria-hidden="true" className="h-1.5 bg-(--team,var(--color-line))" />
        <div className="flex flex-wrap items-start justify-between gap-4 p-5">
          <div className="min-w-0 space-y-2">
            <p className="flex flex-wrap items-center gap-2 text-xs font-semibold tracking-widest text-fg-muted uppercase">
              <span>{SPORT_LABELS[report.sport]}</span>
              <span aria-hidden="true">·</span>
              <span>{positionDef(report.sport, report.position)?.label ?? report.position}</span>
              {report.player && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{report.player.school.name}</span>
                </>
              )}
            </p>
            <h1 id="report-title" className="text-3xl leading-none font-bold text-fg">
              {report.playerName}
            </h1>
            <p className="text-sm text-fg-muted">
              Scouting report by {report.authorName} · version {report.version + 1}
            </p>
            <div className="flex flex-wrap items-center gap-3 text-xs text-fg-muted">
              <ReportStatusBadge status={report.status} />
              <span>
                Created <time dateTime={report.createdAt}>{formatDateTime(report.createdAt)}</time>
              </span>
              {report.submittedAt && (
                <span>
                  Submitted{" "}
                  <time dateTime={report.submittedAt}>{formatDateTime(report.submittedAt)}</time>
                </span>
              )}
              {report.player && (
                <Link href={`/players/${report.player.id}`} className="text-accent hover:underline">
                  Player profile →
                </Link>
              )}
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="text-right">
              <p className="text-[11px] font-semibold tracking-wider text-fg-subtle uppercase">
                Overall
              </p>
              <p className="text-sm text-fg-muted">
                {report.overall != null ? gradeTier(report.overall).label : "Not graded"}
              </p>
            </div>
            <GradeChip value={report.overall} size="lg" precision={CONSENSUS_PRECISION} />
          </div>
        </div>
        {actions.length > 0 && (
          <div className="border-t border-line px-5 py-3">
            <ReportActionsClient
              reportId={report.id}
              version={report.version}
              actions={actions}
              submitBlockers={submitIssues(report)}
            />
          </div>
        )}
      </section>

      {report.review && (
        <div
          role="status"
          className={cn(
            "rounded-lg border px-4 py-3 text-sm",
            report.review.decision === REPORT_STATUSES.APPROVED
              ? "border-success/40 text-fg"
              : "border-danger/40 text-fg",
          )}
        >
          <p
            className={
              report.review.decision === REPORT_STATUSES.APPROVED ? "text-success" : "text-danger"
            }
          >
            {report.review.decision === REPORT_STATUSES.APPROVED ? "Approved" : "Rejected"} by{" "}
            {report.review.reviewerName} ·{" "}
            <time dateTime={report.review.decidedAt}>
              {formatDateTime(report.review.decidedAt)}
            </time>
          </p>
          {report.review.comment && <p className="mt-1 text-fg-muted">“{report.review.comment}”</p>}
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <Card>
            <CardHeader title="Skill grades" description="Whole grades on the 1–10 scale" />
            <CardBody>
              <dl className="space-y-2.5">
                {defs.map((def) => {
                  const grade = report.skills.find((s) => s.key === def.key)?.grade ?? null;
                  return (
                    <div
                      key={def.key}
                      className="grid grid-cols-[9rem_1fr_auto] items-center gap-3"
                    >
                      <dt className="text-sm text-fg-muted">{def.label}</dt>
                      <div aria-hidden="true" className="h-2 rounded bg-raised">
                        {grade != null && (
                          <div
                            className={cn("h-2 rounded", GRADE_CHIP_CLASSES[gradeStep(grade)])}
                            style={{ width: `${grade * 10}%` }}
                          />
                        )}
                      </div>
                      <dd>
                        <GradeChip value={grade} />
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </CardBody>
          </Card>

          <div className="grid gap-4 md:grid-cols-2">
            <TextListCard title="Strengths" items={report.strengths} empty="No strengths listed" />
            <TextListCard
              title="Weaknesses"
              items={report.weaknesses}
              empty="No weaknesses listed"
            />
          </div>

          <Card>
            <CardHeader title="Summary" />
            <CardBody>
              {report.summary ? (
                <p className="text-sm leading-relaxed whitespace-pre-line text-fg">
                  {report.summary}
                </p>
              ) : (
                <p className="text-sm text-fg-subtle">No summary yet.</p>
              )}
            </CardBody>
          </Card>
        </div>

        <div className="space-y-4">
          <ReportComparison report={report} />
          <Card>
            <CardHeader title="History" description="Every revision of this report" />
            <CardBody>
              <ReportTimeline items={history} now={now} />
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}

function TextListCard({ title, items, empty }: { title: string; items: string[]; empty: string }) {
  return (
    <Card>
      <CardHeader title={title} />
      <CardBody>
        {items.length ? (
          <ul className="space-y-1.5 text-sm text-fg">
            {items.map((item) => (
              <li key={item} className="flex gap-2">
                <span aria-hidden="true" className="text-fg-subtle">
                  –
                </span>
                {item}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-fg-subtle">{empty}</p>
        )}
      </CardBody>
    </Card>
  );
}
