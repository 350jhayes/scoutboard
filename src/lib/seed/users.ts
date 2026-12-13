import { hashPassword } from "@/lib/auth/password";
import { DEMO_ROLES, ROLES, demoEmailFor, type Role } from "@/lib/auth/roles";
import { connectDB } from "@/lib/db/connect";
import { User } from "@/models/User";

/** Shared, documented demo password: these accounts are public by design. */
export const DEMO_PASSWORD = "scoutboard-demo";

/** Fictional staff. Any resemblance to real people is coincidental. */
const DEMO_NAMES: Record<Role, string> = {
  [ROLES.ADMIN]: "Alex Okafor",
  [ROLES.GM]: "Morgan Reyes",
  [ROLES.SCOUT]: "Dana Whitfield",
  [ROLES.ANALYST]: "Priya Nair",
  [ROLES.COACH]: "Marcus Bell",
};

/** Idempotent: creates or resets one demo user per role. Safe to run repeatedly. */
export async function seedDemoUsers(): Promise<number> {
  await connectDB();
  await User.syncIndexes();
  const passwordHash = await hashPassword(DEMO_PASSWORD);

  const roles = [...new Set<Role>([...DEMO_ROLES, ...Object.values(ROLES)])];
  await User.bulkWrite(
    roles.map((role) => ({
      updateOne: {
        filter: { email: demoEmailFor(role) },
        update: {
          $set: { name: DEMO_NAMES[role], role, passwordHash, active: true, isDemo: true },
        },
        upsert: true,
      },
    })),
  );
  return roles.length;
}
