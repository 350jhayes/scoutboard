import { Badge } from "@/components/ui/Badge";
import type { WatchlistSummary } from "@/lib/boards/queries";

/** Default / Shared / Private, shown wherever a watchlist is named. */
export function WatchlistBadges({
  list,
}: {
  list: Pick<WatchlistSummary, "shared" | "isDefault">;
}) {
  return (
    <>
      {list.isDefault && <Badge tone="accent">Default</Badge>}
      {list.shared ? <Badge tone="info">Shared</Badge> : <Badge>Private</Badge>}
    </>
  );
}
