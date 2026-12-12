import { transitionRoute } from "@/lib/reports/transition-route";

/** POST /api/reports/:id/revise: the author reopens a rejected report as a draft. Body: { version, comment? } */
export const POST = transitionRoute("revise");
