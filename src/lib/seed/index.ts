import { seedBoards } from "@/lib/seed/boards";
import { generatePlayers, seedPlayers } from "@/lib/seed/players";
import { generateReports, seedReports, seededGrade } from "@/lib/seed/reports";
import { SEED_STAFF_COUNT, seedDemoUsers, seedStaffUsers } from "@/lib/seed/users";

export type SeedSummary = {
  users: number;
  players: number;
  reports: number;
  boards: number;
  watchlists: number;
};

/**
 * Seeds (or resets) all demo data. Used by `pnpm seed`, `pnpm db:local` and E2E.
 * Order matters: reports reference users and players and update players' grades; boards
 * are ordered by those updated grades.
 */
export async function seedDemoData(): Promise<SeedSummary> {
  const users = await seedDemoUsers();
  const staff = await seedStaffUsers();
  const players = await seedPlayers();
  const generated = generatePlayers();
  const reports = await seedReports(generated, staff);
  const reportData = generateReports(generated);
  const { boards, watchlists } = await seedBoards(generated, staff, (p) =>
    seededGrade(p, reportData),
  );
  return { users: users + SEED_STAFF_COUNT, players, reports, boards, watchlists };
}
