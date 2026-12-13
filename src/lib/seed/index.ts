import { seedPlayers } from "@/lib/seed/players";
import { seedDemoUsers } from "@/lib/seed/users";

export type SeedSummary = { users: number; players: number };

/** Seeds (or resets) all demo data. Used by `pnpm seed`, `pnpm db:local` and E2E. */
export async function seedDemoData(): Promise<SeedSummary> {
  const users = await seedDemoUsers();
  const players = await seedPlayers();
  return { users, players };
}
