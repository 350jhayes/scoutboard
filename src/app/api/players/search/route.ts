import { z } from "zod";
import { withApi } from "@/lib/api/handler";
import { PERMISSIONS } from "@/lib/auth/roles";
import { searchPlayers } from "@/lib/players/queries";
import { SPORT_VALUES } from "@/lib/sport";

/**
 * GET /api/players/search?q=dav&limit=8[&sport=nfl]: quick lookup for the ⌘K palette (all
 * sports) and the report form's comparison picker (one sport).
 */
export const GET = withApi(
  {
    access: { permission: PERMISSIONS.PLAYERS_READ },
    query: z.object({
      q: z.string().trim().min(1).max(60),
      limit: z.coerce.number().int().min(1).max(20).optional(),
      sport: z.enum(SPORT_VALUES).optional(),
    }),
  },
  async ({ query }) => searchPlayers(query.q, query.limit, query.sport),
);
