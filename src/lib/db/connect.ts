import mongoose from "mongoose";
import { getEnv } from "@/lib/env";

/**
 * Reuses one Mongoose connection per server instance. In dev, hot reloads re-run this
 * module, so the cache lives on globalThis; on Vercel each warm function instance
 * keeps its connection between invocations.
 */
type Cache = { promise: Promise<typeof mongoose> | null };

const globalForMongoose = globalThis as typeof globalThis & { __mongoose?: Cache };
const cache: Cache = (globalForMongoose.__mongoose ??= { promise: null });

export async function connectDB(): Promise<typeof mongoose> {
  if (mongoose.connection.readyState === 1) return mongoose;

  cache.promise ??= mongoose
    .connect(getEnv().MONGODB_URI, {
      bufferCommands: false,
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 10_000,
    })
    .catch((error: unknown) => {
      cache.promise = null; // allow a retry on the next call
      throw error;
    });

  return cache.promise;
}

export async function disconnectDB(): Promise<void> {
  cache.promise = null;
  await mongoose.disconnect();
}
