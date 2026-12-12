import Link from "next/link";
import { ReportStatusBadge } from "@/components/reports/ReportStatusBadge";
import { EmptyState } from "@/components/ui/EmptyState";
import { GradeChip } from "@/components/ui/GradeChip";
import { Table, TBody, Td, Th, THead, Tr } from "@/components/ui/Table";
import { formatAgo, formatDateTime } from "@/lib/dates";
import { CONSENSUS_PRECISION } from "@/lib/grades";
import type { ReportListItem } from "@/lib/reports/queries";

/** Compact, server-rendered list of reports for dashboard cards. */
export function ReportMiniTable({
  caption,
  items,
  empty,
  showStatus = false,
  showAuthor = true,
}: {
  caption: string;
  items: ReportListItem[];
  empty: { title: string; description: string };
  showStatus?: boolean;
  showAuthor?: boolean;
}) {
  if (items.length === 0) {
    return (
      <div className="p-4">
        <EmptyState title={empty.title} description={empty.description} />
      </div>
    );
  }
  const now = new Date();
  return (
    <Table>
      <caption className="sr-only">{caption}</caption>
      <THead>
        <tr>
          <Th>Player</Th>
          <Th>Pos</Th>
          {showStatus && <Th>Status</Th>}
          {showAuthor && <Th className="hidden sm:table-cell">Author</Th>}
          <Th align="right">Updated</Th>
          <Th align="right">Overall</Th>
        </tr>
      </THead>
      <TBody>
        {items.map((r) => (
          <Tr key={r.id}>
            <Td>
              <Link href={`/reports/${r.id}`} className="font-medium text-fg hover:text-accent">
                {r.playerName}
              </Link>
            </Td>
            <Td className="text-fg-muted">{r.position}</Td>
            {showStatus && (
              <Td>
                <ReportStatusBadge status={r.status} />
              </Td>
            )}
            {showAuthor && <Td className="hidden text-fg-muted sm:table-cell">{r.authorName}</Td>}
            <Td align="right" className="text-fg-muted">
              <time dateTime={r.updatedAt} title={formatDateTime(r.updatedAt)}>
                {formatAgo(r.updatedAt, now)}
              </time>
            </Td>
            <Td align="right">
              <GradeChip value={r.overall} precision={CONSENSUS_PRECISION} />
            </Td>
          </Tr>
        ))}
      </TBody>
    </Table>
  );
}
