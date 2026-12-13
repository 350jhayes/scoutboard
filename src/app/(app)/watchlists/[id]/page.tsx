import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { WatchlistPlayersClient } from "@/app/(app)/watchlists/[id]/WatchlistPlayersClient";
import { WatchlistActions } from "@/components/watchlists/WatchlistDialogs";
import { WatchlistBadges } from "@/components/watchlists/WatchlistBadges";
import { PERMISSIONS } from "@/lib/auth/roles";
import { getCurrentUser, requirePermission } from "@/lib/auth/session";
import { canEditWatchlist } from "@/lib/boards/access";
import { getWatchlist } from "@/lib/boards/queries";
import { formatAgo, formatDateTime } from "@/lib/dates";

type Params = { params: Promise<{ id: string }> };

const loadWatchlist = cache(getWatchlist);

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const [{ id }, user] = await Promise.all([params, getCurrentUser()]);
  const list = user ? await loadWatchlist(user, id) : null;
  return { title: list?.name ?? "Watchlist not found" };
}

export default async function WatchlistPage({ params }: Params) {
  const [{ id }, user] = await Promise.all([
    params,
    requirePermission(PERMISSIONS.WATCHLISTS_MANAGE),
  ]);
  const list = await loadWatchlist(user, id);
  if (!list) notFound();
  const canEdit = canEditWatchlist(user, list);
  const now = new Date().toISOString();

  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-2 text-xs text-fg-muted">
        <Link href="/watchlists" className="hover:text-fg">
          Watchlists
        </Link>
      </nav>
      <header className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl leading-none text-fg">{list.name}</h1>
            <WatchlistBadges list={list} />
          </div>
          <p className="mt-1.5 text-xs text-fg-subtle">
            {canEdit ? "Yours" : `Shared by ${list.ownerName}`} · {list.playerCount}{" "}
            {list.playerCount === 1 ? "player" : "players"} · Updated{" "}
            <time dateTime={list.updatedAt} title={formatDateTime(list.updatedAt)}>
              {formatAgo(list.updatedAt, now)}
            </time>
          </p>
        </div>
        {canEdit && <WatchlistActions list={list} />}
      </header>
      <WatchlistPlayersClient listId={list.id} players={list.players} canEdit={canEdit} now={now} />
    </>
  );
}
