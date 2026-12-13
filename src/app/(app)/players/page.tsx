import type { Metadata } from "next";
import { cookies } from "next/headers";
import { PageHeader } from "@/app/(app)/PageHeader";
import { PlayersClient } from "@/app/(app)/players/PlayersClient";
import { PERMISSIONS } from "@/lib/auth/roles";
import { requirePermission } from "@/lib/auth/session";
import { DRAFT_YEAR } from "@/lib/players/config";
import { parsePlayerQuery, toFilters } from "@/lib/players/filters";
import { listPlayers } from "@/lib/players/queries";
import { SPORT_COOKIE, SPORT_LABELS, parseSport } from "@/lib/sport";

export const metadata: Metadata = { title: "Players" };

/** URL is the source of truth for filters, sort and page; the sport comes from the toggle. */
export default async function PlayersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requirePermission(PERMISSIONS.PLAYERS_READ);
  const [params, cookieStore] = await Promise.all([searchParams, cookies()]);
  const sport = parseSport(cookieStore.get(SPORT_COOKIE)?.value);
  const filters = toFilters(parsePlayerQuery(params), sport);
  const result = await listPlayers(filters);

  return (
    <>
      <PageHeader
        title={`${SPORT_LABELS[sport]} Prospects`}
        description={`${DRAFT_YEAR} draft class · ${result.total} ${result.total === 1 ? "player" : "players"}`}
      />
      <PlayersClient filters={filters} result={result} />
    </>
  );
}
