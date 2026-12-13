import { z } from "zod";
import { ApiError } from "@/lib/api/errors";
import { withApi } from "@/lib/api/handler";
import { PERMISSIONS } from "@/lib/auth/roles";
import { getPlayer } from "@/lib/players/queries";

/** GET /api/players/:id */
export const GET = withApi(
  {
    access: { permission: PERMISSIONS.PLAYERS_READ },
    params: z.object({ id: z.string().regex(/^[a-f0-9]{24}$/i, "Invalid player id") }),
  },
  async ({ params }) => {
    const player = await getPlayer(params.id);
    if (!player) throw new ApiError("NOT_FOUND", "Player not found");
    return player;
  },
);
