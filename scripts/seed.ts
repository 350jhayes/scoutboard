import "./load-env";
import { disconnectDB } from "@/lib/db/connect";
import { seedDemoData } from "@/lib/seed";
import { DEMO_PASSWORD } from "@/lib/seed/users";

async function main() {
  const { users, players, reports } = await seedDemoData();
  console.info(
    `Seeded ${users} users (demo password: ${DEMO_PASSWORD}), ${players} players and ${reports} reports.`,
  );
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => disconnectDB());
