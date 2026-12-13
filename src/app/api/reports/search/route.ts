import { z } from "zod";
import { withApi } from "@/lib/api/handler";
import { PERMISSIONS } from "@/lib/auth/roles";
import { searchReports } from "@/lib/reports/queries";

/** GET /api/reports/search?q=dav&limit=6: reports the caller can see, for the ⌘K palette. */
export const GET = withApi(
  {
    access: { permission: PERMISSIONS.REPORTS_READ_APPROVED },
    query: z.object({
      q: z.string().trim().min(1).max(60),
      limit: z.coerce.number().int().min(1).max(20).optional(),
    }),
  },
  async ({ user, query }) => searchReports(user, query.q, query.limit),
);
