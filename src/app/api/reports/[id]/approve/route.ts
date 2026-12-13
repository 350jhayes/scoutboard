import { transitionRoute } from "@/lib/reports/transition-route";

/** POST /api/reports/:id/approve: a reviewer (gm/admin) approves a pending report. Audited. Body: { version, comment? } */
export const POST = transitionRoute("approve");
