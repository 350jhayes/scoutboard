import { generateSummary, getSummaryState } from "@/lib/ai/service";
import { json, withApi } from "@/lib/api/handler";
import { PERMISSIONS } from "@/lib/auth/roles";
import { idParamsSchema } from "@/lib/validation/ids";

// A generation can take tens of seconds; give it room beyond the SDK timeout.
export const maxDuration = 60;

/** GET /api/players/:id/summary: whether AI is on, the approved-report count, any summary. */
export const GET = withApi(
  {
    access: { permission: PERMISSIONS.REPORTS_READ_APPROVED },
    params: idParamsSchema,
  },
  async ({ params }) => getSummaryState(params.id),
);

/** POST /api/players/:id/summary: returns the current summary, generating it if needed. */
export const POST = withApi(
  {
    access: { permission: PERMISSIONS.AI_SUMMARIZE },
    params: idParamsSchema,
    rateLimit: "ai",
  },
  async ({ user, params }) => json(await generateSummary(user, params.id), { status: 201 }),
);
