import { randomBytes } from "node:crypto";
import { hashPassword } from "@/lib/auth/password";
import { DEMO_ROLES, ROLES, demoEmailFor, type Role } from "@/lib/auth/roles";
import { connectDB } from "@/lib/db/connect";
import type { SeedUserKey } from "@/lib/seed/reports";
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

/**
 * Seeded staff who author reports but aren't demo logins: their passwords are random and
 * never stored anywhere, so nobody can sign in as them.
 */
const STAFF = [
  {
    key: "staffScoutA",
    email: "t.lindqvist@scoutboard.dev",
    name: "Theo Lindqvist",
    role: ROLES.SCOUT,
  },
  { key: "staffScoutB", email: "r.mbeki@scoutboard.dev", name: "Rosa Mbeki", role: ROLES.SCOUT },
] as const;

export const SEED_STAFF_COUNT = STAFF.length;

const DEMO_KEYS: Record<Exclude<SeedUserKey, (typeof STAFF)[number]["key"]>, Role> = {
  demoScout: ROLES.SCOUT,
  demoAnalyst: ROLES.ANALYST,
  demoGm: ROLES.GM,
  demoAdmin: ROLES.ADMIN,
  demoCoach: ROLES.COACH,
};

/** Creates the staff accounts and returns every seeded user (staff and demo) by key. */
export async function seedStaffUsers(): Promise<Record<SeedUserKey, { id: string; role: Role }>> {
  await connectDB();
  for (const staff of STAFF) {
    await User.updateOne(
      { email: staff.email },
      {
        $set: { name: staff.name, role: staff.role, active: true, isDemo: false },
        $setOnInsert: { passwordHash: await hashPassword(randomBytes(24).toString("hex")) },
      },
      { upsert: true },
    );
  }
  const emails = [...STAFF.map((s) => s.email), ...Object.values(DEMO_KEYS).map(demoEmailFor)];
  const users = await User.find({ email: { $in: emails } })
    .select("email role")
    .lean();
  const byEmail = new Map(users.map((u) => [u.email, { id: String(u._id), role: u.role }]));
  const out = {} as Record<SeedUserKey, { id: string; role: Role }>;
  for (const staff of STAFF) out[staff.key] = byEmail.get(staff.email)!;
  for (const [key, role] of Object.entries(DEMO_KEYS)) {
    out[key as keyof typeof DEMO_KEYS] = byEmail.get(demoEmailFor(role))!;
  }
  return out;
}
