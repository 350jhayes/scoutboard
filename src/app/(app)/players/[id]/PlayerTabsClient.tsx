"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useState } from "react";
import { AiSummaryCard } from "@/components/players/AiSummaryCard";
import { ReportsTable } from "@/components/reports/ReportsTable";
import { buttonClasses } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { Tabs } from "@/components/ui/Tabs";
import { MEASUREMENTS, statGroupFor } from "@/lib/players/config";
import { formatMeasurement, formatStat } from "@/lib/players/format";
import type { PlayerDetail, PlayerSeason } from "@/lib/players/queries";
import { AUDIT_ACTIONS, type AuditAction } from "@/lib/audit/actions";
import { formatAgo, formatDateTime } from "@/lib/dates";
import { CONSENSUS_PRECISION, formatGrade } from "@/lib/grades";
import type { PlayerHistoryItem, ReportListItem } from "@/lib/reports/queries";
import type { SummaryState } from "@/lib/ai/service";

// Recharts is only needed on this tab, so it's loaded on demand.
const StatsTrendChart = dynamic(() => import("@/app/(app)/players/[id]/StatsTrendChart"), {
  ssr: false,
  loading: () => <Skeleton className="h-48 w-full" />,
});

import type { PlayerTab } from "@/app/(app)/players/[id]/tabs";

export function PlayerTabsClient({
  player,
  initialTab,
  reports,
  history,
  canWriteReport,
  aiSummary,
  canSummarize,
  now,
}: {
  player: PlayerDetail;
  initialTab: PlayerTab;
  /** Reports on this player the viewer can see. */
  reports: ReportListItem[];
  history: PlayerHistoryItem[];
  canWriteReport: boolean;
  /** AI briefing state, or null when AI isn't set up or the viewer can't read it. */
  aiSummary: SummaryState | null;
  canSummarize: boolean;
  /** Server render time, for relative dates that hydrate identically. */
  now: string;
}) {
  const [tab, setTab] = useState<PlayerTab>(initialTab);

  function selectTab(next: string) {
    setTab(next as PlayerTab);
    // Keep the tab in the URL (shareable, survives reload) without a server round trip.
    const url = new URL(window.location.href);
    if (next === "stats") url.searchParams.delete("tab");
    else url.searchParams.set("tab", next);
    window.history.replaceState(null, "", url);
  }

  return (
    <Tabs
      label="Player details"
      value={tab}
      onValueChange={selectTab}
      items={[
        { id: "stats", label: "Stats", content: <StatsTab player={player} /> },
        {
          id: "reports",
          label: `Reports (${reports.length})`,
          content: (
            <ReportsTab
              player={player}
              reports={reports}
              canWrite={canWriteReport}
              aiSummary={aiSummary}
              canSummarize={canSummarize}
              now={now}
            />
          ),
        },
        {
          id: "history",
          label: "History",
          content: <HistoryTab items={history} now={now} />,
        },
      ]}
    />
  );
}

function StatsTab({ player }: { player: PlayerDetail }) {
  const group = statGroupFor(player.sport, player.position);
  const stats = group?.stats ?? [];
  const keyStat = stats.find((s) => s.key === group?.keyStat);

  const columns: Column<PlayerSeason>[] = [
    { key: "year", header: "Season", cell: (s) => <span className="text-fg">{s.year}</span> },
    { key: "team", header: "Team", cell: (s) => <span className="text-fg-muted">{s.team}</span> },
    ...stats.map((def) => ({
      key: def.key,
      header: (
        <abbr title={def.label} className="no-underline">
          {def.short}
        </abbr>
      ),
      align: "right" as const,
      cell: (s: PlayerSeason) => formatStat(s.stats[def.key], def.format),
    })),
  ];

  return (
    <div className="grid gap-4 xl:grid-cols-3">
      <div className="space-y-4 xl:col-span-2">
        {keyStat && player.seasons.length > 1 && (
          <Card>
            <CardHeader title={`${keyStat.label} by season`} />
            <CardBody>
              <StatsTrendChart
                label={keyStat.label}
                format={keyStat.format}
                data={[...player.seasons]
                  .reverse()
                  .map((s) => ({ season: String(s.year), value: s.stats[keyStat.key] ?? 0 }))}
              />
            </CardBody>
          </Card>
        )}
        <DataTable
          caption="Season stats"
          columns={columns}
          rows={player.seasons}
          getRowId={(s) => String(s.year)}
          empty={{
            title: "No stats recorded",
            description: "Season stats will appear once games are logged.",
          }}
        />
      </div>

      <Card>
        <CardHeader title="Measurements" description="Combine and pro-day testing" />
        <CardBody>
          <dl className="divide-y divide-line">
            {MEASUREMENTS[player.sport].map((def) => (
              <div key={def.key} className="flex items-center justify-between py-1.5 text-sm">
                <dt className="text-fg-muted">{def.label}</dt>
                <dd className={player.measurements[def.key] == null ? "text-fg-subtle" : "text-fg"}>
                  {player.measurements[def.key] == null
                    ? "Did not test"
                    : formatMeasurement(player.measurements[def.key], def.format)}
                </dd>
              </div>
            ))}
          </dl>
        </CardBody>
      </Card>
    </div>
  );
}

function ReportsTab({
  player,
  reports,
  canWrite,
  aiSummary,
  canSummarize,
  now,
}: {
  player: PlayerDetail;
  reports: ReportListItem[];
  canWrite: boolean;
  aiSummary: SummaryState | null;
  canSummarize: boolean;
  now: string;
}) {
  const write = canWrite ? (
    <Link href={`/reports/new?player=${player.id}`} className={buttonClasses("primary", "sm")}>
      Write a report
    </Link>
  ) : undefined;
  return (
    <div className="space-y-3">
      {aiSummary && (
        <AiSummaryCard
          playerId={player.id}
          initial={aiSummary}
          canGenerate={canSummarize}
          now={now}
        />
      )}
      {canWrite && reports.length > 0 && <div className="flex justify-end">{write}</div>}
      <ReportsTable
        caption={`Scouting reports on ${player.firstName} ${player.lastName}`}
        items={reports}
        now={now}
        showPlayer={false}
        empty={{
          title: "No scouting reports yet",
          description: canWrite
            ? "Be the first to grade this player."
            : "Approved scouting reports will appear here.",
          action: write,
        }}
      />
    </div>
  );
}

const HISTORY_VERBS: Record<AuditAction, string> = {
  [AUDIT_ACTIONS.REPORT_SUBMIT]: "submitted a report",
  [AUDIT_ACTIONS.REPORT_APPROVE]: "approved a report",
  [AUDIT_ACTIONS.REPORT_REJECT]: "rejected a report",
  [AUDIT_ACTIONS.REPORT_REVISE]: "reopened a report",
};

function HistoryTab({ items, now }: { items: PlayerHistoryItem[]; now: string }) {
  if (items.length === 0) {
    return (
      <EmptyState
        title="No history yet"
        description="Report reviews and grade changes will appear here."
      />
    );
  }
  return (
    <Card>
      <CardBody>
        <ol className="divide-y divide-line" aria-label="Player history">
          {items.map((item) => {
            const changed =
              item.consensusAfter != null && item.consensusAfter !== item.consensusBefore;
            return (
              <li
                key={item.id}
                className="flex flex-wrap items-baseline justify-between gap-2 py-2 text-sm"
              >
                <span>
                  <span className="text-fg">{item.actorName}</span>{" "}
                  <Link
                    href={`/reports/${item.reportId}`}
                    className="text-fg-muted hover:text-accent"
                  >
                    {HISTORY_VERBS[item.action]}
                  </Link>
                  {changed && (
                    <span className="text-fg-muted">
                      {" "}
                      · consensus{" "}
                      <span data-numeric className="text-fg">
                        {item.consensusBefore != null
                          ? formatGrade(item.consensusBefore, CONSENSUS_PRECISION)
                          : "–"}{" "}
                        → {formatGrade(item.consensusAfter!, CONSENSUS_PRECISION)}
                      </span>
                    </span>
                  )}
                  {item.comment && (
                    <span className="block text-xs text-fg-muted">“{item.comment}”</span>
                  )}
                </span>
                <time
                  dateTime={item.createdAt}
                  title={formatDateTime(item.createdAt)}
                  className="text-xs text-fg-subtle"
                >
                  {formatAgo(item.createdAt, now)}
                </time>
              </li>
            );
          })}
        </ol>
      </CardBody>
    </Card>
  );
}
