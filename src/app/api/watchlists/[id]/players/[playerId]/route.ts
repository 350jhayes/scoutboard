import { withApi } from "@/lib/api/handler";
import { PERMISSIONS } from "@/lib/auth/roles";
import { watchlistPlayerParamsSchema } from "@/lib/boards/schemas";
import { removeFromWatchlist } from "@/lib/boards/service";

/** DELETE /api/watchlists/:id/players/:playerId: remove (owner only; no-op if absent). */
export const DELETE = withApi(
  { access: { permission: PERMISSIONS.WATCHLISTS_MANAGE }, params: watchlistPlayerParamsSchema },
  async ({ user, params }) => {
    await removeFromWatchlist(user, params.id, params.playerId);
    return { watchlistId: params.id, playerId: params.playerId, watching: false };
  },
);
