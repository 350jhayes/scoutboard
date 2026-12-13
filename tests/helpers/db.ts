import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { connectDB, disconnectDB } from "@/lib/db/connect";
import { resetEnvCache } from "@/lib/env";

let server: MongoMemoryReplSet | null = null;

/**
 * Starts a real, isolated MongoDB for one test file: a single-node replica set, like
 * Atlas, so transactions behave as they do in production.
 */
export async function startTestDb(): Promise<void> {
  server = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: "wiredTiger" } });
  process.env.MONGODB_URI = server.getUri("scoutboard-test");
  resetEnvCache();
  await connectDB();
  // Build unique/TTL indexes up front so duplicate-key behaviour is real.
  await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));
}

export async function stopTestDb(): Promise<void> {
  await disconnectDB();
  await server?.stop();
  server = null;
}

export async function clearTestDb(): Promise<void> {
  const collections = await mongoose.connection.db?.collections();
  await Promise.all((collections ?? []).map((c) => c.deleteMany({})));
}
