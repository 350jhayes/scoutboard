import { withApi } from "@/lib/api/handler";
import { PERMISSIONS } from "@/lib/auth/roles";
import { watchlistPlayerSchema } from "@/lib/boards/schemas";
import { addToWatchlist } from "@/lib/boards/service";
import { idParamsSchema } from "@/lib/validation/ids";

/** POST /api/watchlists/:id/players { playerId }: idempotent add (owner only). */
export const POST = withApi(
  {
    access: { permission: PERMISSIONS.WATCHLISTS_MANAGE },
    params: idParamsSchema,
    body: watchlistPlayerSchema,
  },
  async ({ user, params, body }) => {
    await addToWatchlist(user, params.id, body.playerId);
    return { watchlistId: params.id, playerId: body.playerId, watching: true };
  },
);
