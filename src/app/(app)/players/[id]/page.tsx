import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { PlayerHeader } from "@/app/(app)/players/[id]/PlayerHeader";
import { PlayerTabsClient } from "@/app/(app)/players/[id]/PlayerTabsClient";
import { parsePlayerTab } from "@/app/(app)/players/[id]/tabs";
import { PERMISSIONS, can } from "@/lib/auth/roles";
import { requirePermission } from "@/lib/auth/session";
import { fullName } from "@/lib/players/format";
import { getPlayer } from "@/lib/players/queries";
import { getPlayerHistory, listPlayerReports } from "@/lib/reports/queries";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
};

// Deduplicates the lookup between generateMetadata and the page in one request.
const loadPlayer = cache(getPlayer);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const player = await loadPlayer((await params).id);
  return { title: player ? fullName(player) : "Player not found" };
}

export default async function PlayerPage({ params, searchParams }: Props) {
  const user = await requirePermission(PERMISSIONS.PLAYERS_READ);
  const [{ id }, { tab }] = await Promise.all([params, searchParams]);
  const [player, reports, history] = await Promise.all([
    loadPlayer(id),
    listPlayerReports(user, id),
    getPlayerHistory(user, id),
  ]);
  if (!player) notFound();

  return (
    <div className="space-y-4">
      <Link href="/players" className="inline-flex text-sm text-fg-muted hover:text-fg">
        ← All players
      </Link>
      <PlayerHeader player={player} />
      <PlayerTabsClient
        player={player}
        initialTab={parsePlayerTab(tab)}
        reports={reports}
        history={history}
        canWriteReport={can(user.role, PERMISSIONS.REPORTS_CREATE)}
        now={new Date().toISOString()}
      />
    </div>
  );
}
