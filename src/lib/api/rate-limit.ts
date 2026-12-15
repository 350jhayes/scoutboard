import { AI_LIMITS } from "@/lib/ai/config";
import { connectDB } from "@/lib/db/connect";
import { RateLimit } from "@/models/RateLimit";

/**
 * Fixed-window rate limiter backed by MongoDB, so limits are shared across every
 * serverless instance (in-memory counters would reset per instance on Vercel).
 */
export const RATE_LIMITS = {
  /** Sign-in attempts per IP + account. */
  auth: { limit: 10, windowMs: 15 * 60_000 },
  /** Mutating API requests per user. */
  write: { limit: 60, windowMs: 60_000 },
  /** AI summary generation requests per user (see AI_LIMITS). */
  ai: { limit: AI_LIMITS.perUserPerHour, windowMs: 60 * 60_000 },
} as const satisfies Record<string, RateLimitPolicy>;

export type RateLimitPolicy = { limit: number; windowMs: number };
export type RateLimitPolicyName = keyof typeof RATE_LIMITS;

export type RateLimitResult = { allowed: boolean; remaining: number; retryAfterSeconds: number };

export async function checkRateLimit(
  name: string,
  identifier: string,
  policy: RateLimitPolicy,
  now: number = Date.now(),
): Promise<RateLimitResult> {
  await connectDB();
  const windowStart = Math.floor(now / policy.windowMs) * policy.windowMs;
  const windowEnd = windowStart + policy.windowMs;

  // Atomic increment-or-create: safe under concurrent requests.
  const doc = await RateLimit.findOneAndUpdate(
    { key: `${name}:${identifier}:${windowStart}` },
    { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date(windowEnd) } },
    { upsert: true, returnDocument: "after", lean: true },
  );

  const count = doc?.count ?? 1;
  return {
    allowed: count <= policy.limit,
    remaining: Math.max(0, policy.limit - count),
    retryAfterSeconds: Math.ceil((windowEnd - now) / 1000),
  };
}

/** Best-effort client IP. On Vercel, x-forwarded-for is set by the platform. */
export function clientIp(headers: Headers): string {
  return (
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() || headers.get("x-real-ip") || "unknown"
  );
}
