import { z } from "zod";
import { withApi } from "@/lib/api/handler";
import { PERMISSIONS } from "@/lib/auth/roles";
import { searchPlayers } from "@/lib/players/queries";

/** GET /api/players/search?q=dav&limit=8: quick lookup across sports for the ⌘K palette. */
export const GET = withApi(
  {
    access: { permission: PERMISSIONS.PLAYERS_READ },
    query: z.object({
      q: z.string().trim().min(1).max(60),
      limit: z.coerce.number().int().min(1).max(20).optional(),
    }),
  },
  async ({ query }) => searchPlayers(query.q, query.limit),
);
