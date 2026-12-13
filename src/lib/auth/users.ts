import { isValidObjectId } from "mongoose";
import { connectDB } from "@/lib/db/connect";
import type { Role } from "@/lib/auth/roles";
import { User } from "@/models/User";

export type SessionUser = { id: string; email: string; name: string; role: Role };

/**
 * Loads the user behind a session from the database. Authorization uses the *current*
 * role and active flag, so a demoted or deactivated user loses access immediately
 * instead of when their session cookie expires.
 */
export async function resolveActiveUser(id: string): Promise<SessionUser | null> {
  if (!isValidObjectId(id)) return null;
  await connectDB();
  const user = await User.findById(id).select("email name role active").lean();
  if (!user || !user.active) return null;
  return { id: String(user._id), email: user.email, name: user.name, role: user.role };
}
