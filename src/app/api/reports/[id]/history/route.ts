import { ApiError } from "@/lib/api/errors";
import { withApi } from "@/lib/api/handler";
import { PERMISSIONS } from "@/lib/auth/roles";
import { getReportHistory } from "@/lib/reports/queries";
import { idParamsSchema } from "@/lib/validation/ids";

/** GET /api/reports/:id/history: revision timeline, oldest first. */
export const GET = withApi(
  { access: { permission: PERMISSIONS.REPORTS_READ_APPROVED }, params: idParamsSchema },
  async ({ user, params }) => {
    const history = await getReportHistory(user, params.id);
    if (!history) throw new ApiError("NOT_FOUND", "Report not found");
    return history;
  },
);
