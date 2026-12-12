import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/auth";
import { FORBIDDEN_PATH, SIGN_IN_PATH } from "@/lib/auth/access";
import { can, type Permission } from "@/lib/auth/roles";
import { resolveActiveUser, type SessionUser } from "@/lib/auth/users";

/** For server components and layouts. API routes use withApi instead. */
export async function getCurrentUser(): Promise<SessionUser | null> {
  const session = await auth();
  const id = session?.user?.id;
  return id ? resolveActiveUser(id) : null;
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect(SIGN_IN_PATH);
  return user;
}

export async function requirePermission(permission: Permission): Promise<SessionUser> {
  const user = await requireUser();
  if (!can(user.role, permission)) redirect(FORBIDDEN_PATH);
  return user;
}
