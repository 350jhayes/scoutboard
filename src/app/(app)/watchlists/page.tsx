import type { Metadata } from "next";
import type { Route } from "next";
import Link from "next/link";
import { PageHeader } from "@/app/(app)/PageHeader";
import { Card, CardHeader } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { TBody, THead, Table, Td, Th, Tr } from "@/components/ui/Table";
import { NewWatchlistButton } from "@/components/watchlists/WatchlistDialogs";
import { WatchlistBadges } from "@/components/watchlists/WatchlistBadges";
import { PERMISSIONS } from "@/lib/auth/roles";
import { requirePermission } from "@/lib/auth/session";
import { listWatchlists, type WatchlistSummary } from "@/lib/boards/queries";
import { ensureDefaultWatchlist } from "@/lib/boards/service";
import { formatAgo, formatDateTime } from "@/lib/dates";

export const metadata: Metadata = { title: "Watchlists" };

/** Your watchlists (the default one first) and the lists colleagues have shared. */
export default async function WatchlistsPage() {
  const user = await requirePermission(PERMISSIONS.WATCHLISTS_MANAGE);
  await ensureDefaultWatchlist(user); // idempotent: every user has a list to add to
  const { mine, shared } = await listWatchlists(user);
  const now = new Date().toISOString();

  return (
    <>
      <PageHeader
        title="Watchlists"
        description="Players you're tracking, plus lists your colleagues share"
        actions={<NewWatchlistButton />}
      />
      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title="Your watchlists" description="Private unless you share them" />
          <WatchlistTable caption="Your watchlists" lists={mine} now={now} />
        </Card>
        <Card>
          <CardHeader title="Shared by staff" description="Read-only lists from colleagues" />
          {shared.length === 0 ? (
            <div className="p-4">
              <EmptyState
                title="Nothing shared yet"
                description="When a colleague shares a watchlist, it shows up here."
              />
            </div>
          ) : (
            <WatchlistTable
              caption="Watchlists shared by staff"
              lists={shared}
              now={now}
              showOwner
            />
          )}
        </Card>
      </div>
    </>
  );
}

function WatchlistTable({
  caption,
  lists,
  now,
  showOwner = false,
}: {
  caption: string;
  lists: WatchlistSummary[];
  now: string;
  showOwner?: boolean;
}) {
  return (
    <Table>
      <caption className="sr-only">{caption}</caption>
      <THead>
        <tr>
          <Th>Name</Th>
          {showOwner && <Th>Owner</Th>}
          <Th align="right">Players</Th>
          <Th align="right">Updated</Th>
        </tr>
      </THead>
      <TBody>
        {lists.map((list) => (
          <Tr key={list.id}>
            <Td>
              <div className="flex items-center gap-2">
                <Link
                  href={`/watchlists/${list.id}` as Route}
                  className="font-medium text-fg hover:text-accent"
                >
                  {list.name}
                </Link>
                {!showOwner && <WatchlistBadges list={list} />}
              </div>
            </Td>
            {showOwner && <Td className="text-fg-muted">{list.ownerName}</Td>}
            <Td align="right">{list.playerCount}</Td>
            <Td align="right" className="text-fg-muted">
              <time dateTime={list.updatedAt} title={formatDateTime(list.updatedAt)}>
                {formatAgo(list.updatedAt, now)}
              </time>
            </Td>
          </Tr>
        ))}
      </TBody>
    </Table>
  );
}
