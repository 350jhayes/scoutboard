import { ReportStatusBadge } from "@/components/reports/ReportStatusBadge";
import { GradeChip } from "@/components/ui/GradeChip";
import { formatAgo, formatDateTime } from "@/lib/dates";
import { CONSENSUS_PRECISION } from "@/lib/grades";
import type { ReportRevisionItem } from "@/lib/reports/queries";
import { REPORT_ACTION_LABELS } from "@/lib/reports/status";

/** Revision history, newest first: who did what, when, and what changed. */
export function ReportTimeline({ items, now }: { items: ReportRevisionItem[]; now: string }) {
  if (items.length === 0) return <p className="text-sm text-fg-subtle">No history yet.</p>;
  return (
    <ol className="relative space-y-4 border-l border-line pl-4" aria-label="Revision history">
      {[...items].reverse().map((rev) => (
        <li key={rev.id} className="relative">
          <span
            aria-hidden="true"
            className="absolute top-1.5 -left-[1.3rem] size-2 rounded-full bg-line-strong"
          />
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
            <span className="text-fg">{rev.actorName}</span>
            <span className="text-fg-muted">{REPORT_ACTION_LABELS[rev.action]}</span>
            {rev.fromStatus !== rev.toStatus && <ReportStatusBadge status={rev.toStatus} />}
          </div>
          <p className="mt-0.5 flex items-center gap-2 text-xs text-fg-subtle">
            <time dateTime={rev.createdAt} title={formatDateTime(rev.createdAt)}>
              {formatAgo(rev.createdAt, now)}
            </time>
            <span aria-hidden="true">·</span>
            <span>v{rev.version + 1}</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1">
              Overall <GradeChip value={rev.overall} precision={CONSENSUS_PRECISION} />
            </span>
          </p>
          {rev.changes.length > 0 && (
            <p className="mt-1 text-xs text-fg-muted">Changed: {rev.changes.join(", ")}</p>
          )}
          {rev.comment && <p className="mt-1 text-xs text-fg-muted">“{rev.comment}”</p>}
        </li>
      ))}
    </ol>
  );
}
