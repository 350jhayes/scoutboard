import { withApi } from "@/lib/api/handler";
import { getReport } from "@/lib/reports/queries";
import { transitionSchema } from "@/lib/reports/schemas";
import { transitionReport } from "@/lib/reports/service";
import { WORKFLOW, type WorkflowAction } from "@/lib/reports/workflow";
import { idParamsSchema } from "@/lib/validation/ids";

/**
 * Builds POST /api/reports/:id/<action>. The route's required permission comes straight
 * from the workflow table, so the route and the state machine can't disagree. withApi
 * checks it first (a scout calling /approve gets 403 before any report is loaded); the
 * workflow then checks authorship, self-review and state.
 */
export function transitionRoute(action: Exclude<WorkflowAction, "edit">) {
  return withApi(
    {
      access: { permission: WORKFLOW[action].permission },
      params: idParamsSchema,
      body: transitionSchema,
    },
    async ({ user, params, body }) => {
      await transitionReport(user, params.id, action, body);
      return getReport(user, params.id);
    },
  );
}
