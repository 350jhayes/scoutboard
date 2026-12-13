import { ApiError } from "@/lib/api/errors";
import { withApi } from "@/lib/api/handler";
import { PERMISSIONS } from "@/lib/auth/roles";
import { getReport } from "@/lib/reports/queries";
import { updateReportSchema } from "@/lib/reports/schemas";
import { updateReport } from "@/lib/reports/service";
import { idParamsSchema } from "@/lib/validation/ids";

/** GET /api/reports/:id. Reports the caller can't see are a 404, like missing ones. */
export const GET = withApi(
  { access: { permission: PERMISSIONS.REPORTS_READ_APPROVED }, params: idParamsSchema },
  async ({ user, params }) => {
    const report = await getReport(user, params.id);
    if (!report) throw new ApiError("NOT_FOUND", "Report not found");
    return report;
  },
);

/** PATCH /api/reports/:id: the author edits their draft. Body includes the version seen. */
export const PATCH = withApi(
  {
    access: { permission: PERMISSIONS.REPORTS_CREATE },
    params: idParamsSchema,
    body: updateReportSchema,
  },
  async ({ user, params, body }) => {
    await updateReport(user, params.id, body);
    return getReport(user, params.id);
  },
);
