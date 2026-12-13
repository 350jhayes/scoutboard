/**
 * Starts a throwaway local MongoDB (no Docker or Atlas needed) and seeds it.
 * Used for local development and by Playwright. Data is wiped when it stops.
 *
 * It runs as a single-node replica set because report approvals use multi-document
 * transactions (Atlas is always a replica set; see ADR 0006).
 *
 *   pnpm db:local            → mongodb://127.0.0.1:27017/scoutboard
 *   LOCAL_DB_PORT=27019 pnpm db:local
 */
import { MongoMemoryReplSet } from "mongodb-memory-server";

const port = Number(process.env.LOCAL_DB_PORT ?? 27017);

async function main() {
  const server = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: "wiredTiger", ip: "127.0.0.1" },
    instanceOpts: [{ port }],
  });
  const uri = server.getUri("scoutboard");
  process.env.MONGODB_URI = uri;
  process.env.AUTH_SECRET ??= "local-db-script-does-not-use-auth-secret-000";

  const { seedDemoData } = await import("@/lib/seed");
  const { disconnectDB } = await import("@/lib/db/connect");
  const { users, players, reports, boards, watchlists } = await seedDemoData();
  await disconnectDB();

  console.info(
    `Local MongoDB ready at ${uri} (${users} users, ${players} players, ${reports} reports, ${boards} boards, ${watchlists} watchlists). Ctrl+C to stop.`,
  );

  const shutdown = async () => {
    await server.stop();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
