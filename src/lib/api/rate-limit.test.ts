import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { checkRateLimit, clientIp } from "@/lib/api/rate-limit";
import { clearTestDb, startTestDb, stopTestDb } from "../../../tests/helpers/db";

beforeAll(startTestDb);
afterAll(stopTestDb);
beforeEach(clearTestDb);

const policy = { limit: 3, windowMs: 60_000 };
const t0 = 1_800_000_000_000; // aligned to a window boundary

describe("checkRateLimit", () => {
  it("allows up to the limit, then blocks", async () => {
    const results = [];
    for (let i = 0; i < 4; i++) results.push(await checkRateLimit("test", "ip:1", policy, t0));
    expect(results.map((r) => r.allowed)).toEqual([true, true, true, false]);
    expect(results.map((r) => r.remaining)).toEqual([2, 1, 0, 0]);
    expect(results[3]?.retryAfterSeconds).toBe(60);
  });

  it("resets in the next window", async () => {
    for (let i = 0; i < 4; i++) await checkRateLimit("test", "ip:1", policy, t0);
    const next = await checkRateLimit("test", "ip:1", policy, t0 + policy.windowMs);
    expect(next.allowed).toBe(true);
  });

  it("counts identifiers and policies separately", async () => {
    for (let i = 0; i < 4; i++) await checkRateLimit("test", "ip:1", policy, t0);
    expect((await checkRateLimit("test", "ip:2", policy, t0)).allowed).toBe(true);
    expect((await checkRateLimit("other", "ip:1", policy, t0)).allowed).toBe(true);
  });

  it("stays correct under concurrent requests", async () => {
    const results = await Promise.all(
      Array.from({ length: 10 }, () => checkRateLimit("test", "burst", policy, t0)),
    );
    expect(results.filter((r) => r.allowed)).toHaveLength(policy.limit);
  });
});

describe("clientIp", () => {
  it("uses the first x-forwarded-for address", () => {
    expect(clientIp(new Headers({ "x-forwarded-for": "203.0.113.9, 10.0.0.1" }))).toBe(
      "203.0.113.9",
    );
  });

  it("falls back when no address is present", () => {
    expect(clientIp(new Headers())).toBe("unknown");
  });
});
