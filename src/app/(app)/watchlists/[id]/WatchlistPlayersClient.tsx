"use client";

import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ReportStatusBadge } from "@/components/reports/ReportStatusBadge";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { GradeChip } from "@/components/ui/GradeChip";
import { IconX } from "@/components/ui/icons";
import { apiSend, errorMessage } from "@/lib/api/client";
import type { WatchlistPlayer } from "@/lib/boards/queries";
import { formatAgo, formatDateTime } from "@/lib/dates";
import { CONSENSUS_PRECISION } from "@/lib/grades";
import { formatRound, fullName } from "@/lib/players/format";
import { SPORT_LABELS } from "@/lib/sport";

/** A watchlist's players: sortable, with the latest report and (for the owner) Remove. */
export function WatchlistPlayersClient({
  listId,
  players,
  canEdit,
  now,
}: {
  listId: string;
  players: WatchlistPlayer[];
  canEdit: boolean;
  now: string;
}) {
  const router = useRouter();
  const [removing, setRemoving] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function remove(player: WatchlistPlayer) {
    setRemoving(player.id);
    setError(null);
    try {
      await apiSend("DELETE", `/api/watchlists/${listId}/players/${player.id}`);
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setRemoving(null);
    }
  }

  const columns: Column<WatchlistPlayer>[] = [
    {
      key: "player",
      header: "Player",
      sortValue: (p) => `${p.lastName} ${p.firstName}`,
      cell: (p) => (
        <Link href={`/players/${p.id}` as Route} className="font-medium text-fg hover:text-accent">
          {fullName(p)}
        </Link>
      ),
    },
    { key: "pos", header: "Pos", cell: (p) => <span className="text-fg-muted">{p.position}</span> },
    {
      key: "school",
      header: "School",
      className: "hidden sm:table-cell",
      cell: (p) => <span className="text-fg-muted">{p.schoolAbbr}</span>,
    },
    {
      key: "sport",
      header: "Sport",
      sortValue: (p) => p.sport,
      cell: (p) => <span className="text-fg-muted">{SPORT_LABELS[p.sport]}</span>,
    },
    {
      key: "proj",
      header: "Proj",
      align: "right",
      className: "hidden md:table-cell",
      sortValue: (p) => p.projectedRound ?? 99,
      cell: (p) => <span className="text-fg-muted">{formatRound(p.projectedRound)}</span>,
    },
    {
      key: "grade",
      header: "Grade",
      align: "right",
      sortValue: (p) => p.grade,
      cell: (p) => <GradeChip value={p.grade} precision={CONSENSUS_PRECISION} />,
    },
    {
      key: "latest",
      header: "Latest report",
      sortValue: (p) => p.latestReport?.updatedAt,
      cell: (p) =>
        p.latestReport ? (
          <Link
            href={`/reports/${p.latestReport.id}` as Route}
            className="inline-flex items-center gap-2 hover:text-fg"
          >
            <ReportStatusBadge status={p.latestReport.status} />
            <span className="text-xs text-fg-muted">
              {formatAgo(p.latestReport.updatedAt, now)}
            </span>
          </Link>
        ) : (
          <span className="text-fg-subtle">–</span>
        ),
    },
    {
      key: "added",
      header: "Added",
      align: "right",
      className: "hidden lg:table-cell",
      sortValue: (p) => p.addedAt,
      cell: (p) => (
        <time dateTime={p.addedAt} title={formatDateTime(p.addedAt)} className="text-fg-muted">
          {formatAgo(p.addedAt, now)}
        </time>
      ),
    },
  ];

  return (
    <div className="space-y-2">
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <DataTable
        caption="Players on this watchlist"
        columns={columns}
        rows={players}
        getRowId={(p) => p.id}
        defaultSort={{ key: "grade", direction: "desc" }}
        initialDirectionFor={(key) =>
          key === "grade" || key === "added" || key === "latest" ? "desc" : "asc"
        }
        rowActions={
          canEdit
            ? (p) => (
                <button
                  type="button"
                  onClick={() => void remove(p)}
                  disabled={removing !== null}
                  aria-label={`Remove ${fullName(p)} from this watchlist`}
                  className="flex size-7 items-center justify-center rounded text-fg-subtle hover:bg-overlay hover:text-danger disabled:opacity-40"
                >
                  <IconX />
                </button>
              )
            : undefined
        }
        empty={{
          title: "No players yet",
          description: canEdit
            ? "Use the Watch button on any player's profile to add them here."
            : "The owner hasn't added anyone yet.",
        }}
      />
    </div>
  );
}
