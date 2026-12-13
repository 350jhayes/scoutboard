import { json, withApi } from "@/lib/api/handler";
import { PERMISSIONS } from "@/lib/auth/roles";
import { REPORT_PAGE_SIZE, reportQuerySchema, toReportFilters } from "@/lib/reports/filters";
import { getReport, listReports } from "@/lib/reports/queries";
import { createReportSchema } from "@/lib/reports/schemas";
import { createReport } from "@/lib/reports/service";
import { z } from "zod";

/**
 * GET /api/reports?sport=&view=all|mine|queue&status=&sort=&dir=&page=&limit=
 * Every role can call it; lib/reports/visibility decides which reports come back.
 */
export const GET = withApi(
  {
    access: { permission: PERMISSIONS.REPORTS_READ_APPROVED },
    query: reportQuerySchema.extend({
      limit: z.coerce.number().int().min(1).max(50).optional(),
    }),
  },
  async ({ user, query }) =>
    listReports(user, toReportFilters(query), query.limit ?? REPORT_PAGE_SIZE),
);

/** POST /api/reports: starts a draft report on a player. */
export const POST = withApi(
  { access: { permission: PERMISSIONS.REPORTS_CREATE }, body: createReportSchema },
  async ({ user, body }) => {
    const id = await createReport(user, body);
    return json(await getReport(user, id), { status: 201 });
  },
);
