import "./load-env";
import { disconnectDB } from "@/lib/db/connect";
import { seedDemoData } from "@/lib/seed";
import { DEMO_PASSWORD } from "@/lib/seed/users";

async function main() {
  const { users, players } = await seedDemoData();
  console.info(`Seeded ${users} demo users (password: ${DEMO_PASSWORD}) and ${players} players.`);
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => disconnectDB());
