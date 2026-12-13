import { withApi } from "@/lib/api/handler";
import { permissionsFor } from "@/lib/auth/roles";

/** GET /api/me: the signed-in user and their permissions. */
export const GET = withApi({ access: "authenticated" }, async ({ user }) => ({
  user,
  permissions: permissionsFor(user.role),
}));
