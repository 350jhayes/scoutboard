import { ApiError } from "@/lib/api/errors";
import { withApi } from "@/lib/api/handler";
import { PERMISSIONS } from "@/lib/auth/roles";
import { getWatchlist } from "@/lib/boards/queries";
import { updateWatchlistSchema } from "@/lib/boards/schemas";
import { deleteWatchlist, updateWatchlist } from "@/lib/boards/service";
import { idParamsSchema } from "@/lib/validation/ids";

const access = { permission: PERMISSIONS.WATCHLISTS_MANAGE };

/** GET /api/watchlists/:id. Someone else's private list is a 404, like a missing one. */
export const GET = withApi({ access, params: idParamsSchema }, async ({ user, params }) => {
  const list = await getWatchlist(user, params.id);
  if (!list) throw new ApiError("NOT_FOUND", "Watchlist not found");
  return list;
});

/** PATCH /api/watchlists/:id: rename or share/unshare (owner only). */
export const PATCH = withApi(
  { access, params: idParamsSchema, body: updateWatchlistSchema },
  async ({ user, params, body }) => {
    await updateWatchlist(user, params.id, body);
    return getWatchlist(user, params.id);
  },
);

/** DELETE /api/watchlists/:id (owner only; not the default list). */
export const DELETE = withApi({ access, params: idParamsSchema }, async ({ user, params }) => {
  await deleteWatchlist(user, params.id);
  return { id: params.id };
});
