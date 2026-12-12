import { generatePlayers, seedPlayers } from "@/lib/seed/players";
import { seedReports } from "@/lib/seed/reports";
import { SEED_STAFF_COUNT, seedDemoUsers, seedStaffUsers } from "@/lib/seed/users";

export type SeedSummary = { users: number; players: number; reports: number };

/**
 * Seeds (or resets) all demo data. Used by `pnpm seed`, `pnpm db:local` and E2E.
 * Order matters: reports reference users and players, and update players' grades.
 */
export async function seedDemoData(): Promise<SeedSummary> {
  const users = await seedDemoUsers();
  const staff = await seedStaffUsers();
  const players = await seedPlayers();
  const reports = await seedReports(generatePlayers(), staff);
  return { users: users + SEED_STAFF_COUNT, players, reports };
}
