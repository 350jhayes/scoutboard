"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { Tabs } from "@/components/ui/Tabs";
import { MEASUREMENTS, statGroupFor } from "@/lib/players/config";
import { formatMeasurement, formatStat } from "@/lib/players/format";
import type { PlayerDetail, PlayerSeason } from "@/lib/players/queries";

// Recharts is only needed on this tab, so it's loaded on demand.
const StatsTrendChart = dynamic(() => import("@/app/(app)/players/[id]/StatsTrendChart"), {
  ssr: false,
  loading: () => <Skeleton className="h-48 w-full" />,
});

import type { PlayerTab } from "@/app/(app)/players/[id]/tabs";

export function PlayerTabsClient({
  player,
  initialTab,
}: {
  player: PlayerDetail;
  initialTab: PlayerTab;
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
          label: "Reports",
          content: (
            <EmptyState
              title="No scouting reports yet"
              description="Graded scouting reports for this player will appear here."
            />
          ),
        },
        {
          id: "history",
          label: "History",
          content: (
            <EmptyState
              title="No history yet"
              description="Grade changes and report revisions will appear here."
            />
          ),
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
