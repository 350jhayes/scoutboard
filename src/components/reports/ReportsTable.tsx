"use client";

import Link from "next/link";
import { ReportStatusBadge } from "@/components/reports/ReportStatusBadge";
import { buttonClasses } from "@/components/ui/Button";
import { DataTable, type Column, type SortState } from "@/components/ui/DataTable";
import { GradeChip } from "@/components/ui/GradeChip";
import { formatAgo, formatDateTime } from "@/lib/dates";
import { CONSENSUS_PRECISION } from "@/lib/grades";
import type { ReportListItem } from "@/lib/reports/queries";

/**
 * Reports table used by the reports list (server-sorted) and a player's Reports tab
 * (client-sorted). `now` is the server's render time so relative dates hydrate cleanly.
 */
export function ReportsTable({
  items,
  now,
  caption,
  showPlayer = true,
  empty,
  sort,
  onSortChange,
}: {
  items: ReportListItem[];
  now: string;
  caption: string;
  showPlayer?: boolean;
  empty: { title: string; description?: React.ReactNode; action?: React.ReactNode };
  /** Pass to sort on the server; omit to sort in the browser. */
  sort?: SortState;
  onSortChange?: (sort: SortState) => void;
}) {
  const serverSorted = sort !== undefined;
  const sortable = <T,>(fn: (r: ReportListItem) => T) => (serverSorted ? undefined : fn);

  const columns: Column<ReportListItem>[] = [
    ...(showPlayer
      ? [
          {
            key: "player",
            header: "Player",
            sortable: serverSorted,
            sortValue: sortable((r) => r.playerName),
            cell: (r: ReportListItem) => (
              <Link href={`/reports/${r.id}`} className="font-medium text-fg hover:text-accent">
                {r.playerName}
              </Link>
            ),
          },
          {
            key: "position",
            header: "Pos",
            cell: (r: ReportListItem) => <span className="text-fg-muted">{r.position}</span>,
          },
        ]
      : []),
    {
      key: "status",
      header: "Status",
      cell: (r) =>
        showPlayer ? (
          <ReportStatusBadge status={r.status} />
        ) : (
          // The visible status starts the accessible name (voice control users say what they
          // see); the author is added for screen readers.
          <Link href={`/reports/${r.id}`}>
            <ReportStatusBadge status={r.status} />
            <span className="sr-only">, report by {r.authorName}</span>
          </Link>
        ),
    },
    {
      key: "author",
      header: "Author",
      cell: (r) => <span className="text-fg-muted">{r.authorName}</span>,
    },
    {
      key: "updated",
      header: "Updated",
      align: "right",
      sortable: serverSorted,
      sortValue: sortable((r) => r.updatedAt),
      cell: (r) => (
        <time dateTime={r.updatedAt} title={formatDateTime(r.updatedAt)} className="text-fg-muted">
          {formatAgo(r.updatedAt, now)}
        </time>
      ),
    },
    {
      key: "overall",
      header: "Overall",
      align: "right",
      sortable: serverSorted,
      sortValue: sortable((r) => r.overall),
      cell: (r) => <GradeChip value={r.overall} precision={CONSENSUS_PRECISION} />,
    },
  ];

  return (
    <DataTable
      caption={caption}
      columns={columns}
      rows={items}
      getRowId={(r) => r.id}
      sort={sort}
      onSortChange={onSortChange}
      initialDirectionFor={(key) => (key === "player" ? "asc" : "desc")}
      empty={empty}
      rowActions={(r) => (
        <>
          <Link href={`/reports/${r.id}`} className={buttonClasses("ghost", "sm")}>
            Open
          </Link>
          {showPlayer && (
            <Link
              href={`/players/${r.playerId}?tab=reports`}
              className={buttonClasses("ghost", "sm")}
            >
              Player
            </Link>
          )}
        </>
      )}
    />
  );
}
