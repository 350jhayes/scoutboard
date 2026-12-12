import "./load-env";
import { disconnectDB } from "@/lib/db/connect";
import { DEMO_PASSWORD, seedDemoUsers } from "@/lib/seed/users";

async function main() {
  const count = await seedDemoUsers();
  console.info(`Seeded ${count} demo users (password: ${DEMO_PASSWORD}).`);
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => disconnectDB());
