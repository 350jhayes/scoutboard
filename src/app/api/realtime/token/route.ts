import { ApiError } from "@/lib/api/errors";
import { withApi } from "@/lib/api/handler";
import { PERMISSIONS } from "@/lib/auth/roles";
import { createRealtimeToken, realtimeEnabled } from "@/lib/realtime/server";

/**
 * GET /api/realtime/token: a signed Ably token request for the signed-in user, which the
 * browser exchanges for a token that can only listen to boards and join their presence.
 * Boards are team-wide (everyone with boards:read sees every board), so one capability
 * covers them all. 503 when live collaboration is off.
 */
export const GET = withApi(
  { access: { permission: PERMISSIONS.BOARDS_READ } },
  async ({ user }) => {
    if (!realtimeEnabled()) {
      throw new ApiError("SERVICE_UNAVAILABLE", "Live collaboration is turned off");
    }
    return createRealtimeToken(user.id);
  },
);
