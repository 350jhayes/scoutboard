import { ApiError } from "@/lib/api/errors";
import { json, withApi } from "@/lib/api/handler";
import { PERMISSIONS } from "@/lib/auth/roles";
import { getWatchlist, listWatchlists } from "@/lib/boards/queries";
import { createWatchlistSchema } from "@/lib/boards/schemas";
import { createWatchlist, ensureDefaultWatchlist } from "@/lib/boards/service";

/** GET /api/watchlists: { mine, shared }. Creates the caller's default list on first use. */
export const GET = withApi(
  { access: { permission: PERMISSIONS.WATCHLISTS_MANAGE } },
  async ({ user }) => {
    await ensureDefaultWatchlist(user);
    return listWatchlists(user);
  },
);

/** POST /api/watchlists: a new list, private unless `shared: true`. */
export const POST = withApi(
  { access: { permission: PERMISSIONS.WATCHLISTS_MANAGE }, body: createWatchlistSchema },
  async ({ user, body }) => {
    const id = await createWatchlist(user, body);
    const list = await getWatchlist(user, id);
    if (!list) throw new ApiError("INTERNAL_ERROR", "Watchlist was not saved");
    return json(list, { status: 201 });
  },
);
