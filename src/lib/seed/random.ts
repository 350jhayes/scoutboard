import { createHash } from "node:crypto";
import { Types } from "mongoose";

/**
 * Seeded pseudo-random numbers (mulberry32). The same seed always produces the same demo
 * data, so nightly resets, screenshots and tests are stable.
 */
export type Random = {
  next: () => number;
  int: (min: number, max: number) => number;
  float: (min: number, max: number, decimals?: number) => number;
  pick: <T>(items: readonly T[]) => T;
  chance: (probability: number) => boolean;
  /** Roughly normal, mean 0, sd 1. */
  gaussian: () => number;
};

export function createRandom(seed: number): Random {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const round = (value: number, decimals: number) => Number(value.toFixed(decimals));
  return {
    next,
    int: (min, max) => min + Math.floor(next() * (max - min + 1)),
    float: (min, max, decimals = 2) => round(min + next() * (max - min), decimals),
    pick: (items) => items[Math.floor(next() * items.length)]!,
    chance: (p) => next() < p,
    gaussian: () => (next() + next() + next() + next() - 2) * 1.7,
  };
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** A deterministic ObjectId from a key, so re-seeding gives every document the same id. */
export function stableId(key: string): Types.ObjectId {
  return new Types.ObjectId(createHash("sha1").update(key).digest("hex").slice(0, 24));
}
