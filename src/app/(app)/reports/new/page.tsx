import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/app/(app)/PageHeader";
import { ChoosePlayerClient } from "@/app/(app)/reports/new/ChoosePlayerClient";
import { ReportForm } from "@/components/reports/ReportForm";
import { PERMISSIONS } from "@/lib/auth/roles";
import { requirePermission } from "@/lib/auth/session";
import { positionDef } from "@/lib/players/config";
import { getReportPlayer } from "@/lib/reports/queries";
import { SPORT_LABELS } from "@/lib/sport";

export const metadata: Metadata = { title: "New report" };

/** /reports/new?player=<id>. Without a player, asks for one first. */
export default async function NewReportPage({
  searchParams,
}: {
  searchParams: Promise<{ player?: string }>;
}) {
  await requirePermission(PERMISSIONS.REPORTS_CREATE);
  const { player: playerId } = await searchParams;
  const player = playerId ? await getReportPlayer(playerId) : null;

  if (!player) {
    return (
      <>
        <PageHeader title="New report" description="Choose the player you're scouting" />
        <ChoosePlayerClient notFound={Boolean(playerId)} />
      </>
    );
  }

  return (
    <>
      <Link
        href={`/players/${player.id}`}
        className="mb-3 inline-flex text-sm text-fg-muted hover:text-fg"
      >
        ← {player.name}
      </Link>
      <PageHeader
        title={`Report: ${player.name}`}
        description={`${SPORT_LABELS[player.sport]} · ${positionDef(player.sport, player.position)?.label ?? player.position} · ${player.school.name}`}
      />
      <ReportForm player={player} />
    </>
  );
}
