/**
 * Auth.js's own request handler (sign-in, callbacks, CSRF, session). This is the one
 * documented exception to the withApi rule: the library owns this route. Sign-in rate
 * limiting happens inside the providers' authorize() (src/lib/auth/auth.ts).
 */
import { handlers } from "@/lib/auth/auth";

export const { GET, POST } = handlers;
