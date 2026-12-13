import { transitionRoute } from "@/lib/reports/transition-route";

/** POST /api/reports/:id/submit: the author sends a complete draft for review. Body: { version, comment? } */
export const POST = transitionRoute("submit");
