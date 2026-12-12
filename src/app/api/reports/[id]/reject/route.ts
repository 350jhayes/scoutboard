import { transitionRoute } from "@/lib/reports/transition-route";

/** POST /api/reports/:id/reject: a reviewer rejects a pending report with a comment. Audited. Body: { version, comment? } */
export const POST = transitionRoute("reject");
