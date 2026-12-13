import { withApi } from "@/lib/api/handler";
import { PERMISSIONS } from "@/lib/auth/roles";
import { PAGE_SIZE, playerApiQuerySchema, toFilters } from "@/lib/players/filters";
import { listPlayers } from "@/lib/players/queries";

/**
 * GET /api/players?sport=nfl&q=&pos=&class=&round=&minGrade=&sort=&dir=&page=&limit=
 * Same filters as the /players page, which calls listPlayers() directly.
 */
export const GET = withApi(
  { access: { permission: PERMISSIONS.PLAYERS_READ }, query: playerApiQuerySchema },
  async ({ query }) => listPlayers(toFilters(query), query.limit ?? PAGE_SIZE),
);
