/**
 * Limits for big boards and watchlists. The one place to change them: schemas, models,
 * services and the UI all read from here.
 */
export const BOARD_LIMITS = {
  nameMax: 60,
  descriptionMax: 280,
  playersMax: 150,
  tiersMax: 12,
  tierLabelMax: 40,
} as const;

export const WATCHLIST_LIMITS = {
  nameMax: 60,
  playersMax: 200,
  /** Watchlists one user can own (the default list included). */
  perUserMax: 20,
} as const;

/** Name of the watchlist every user gets automatically (the profile "Watch" button). */
export const DEFAULT_WATCHLIST_NAME = "My watchlist";

/** Suggested names for the next tier divider, in order. */
export const DEFAULT_TIER_LABELS = [
  "Tier 1 · Blue chip",
  "Tier 2 · Day-one starter",
  "Tier 3 · Starter",
  "Tier 4 · Rotation",
  "Tier 5 · Developmental",
  "Tier 6 · Depth",
] as const;

export function nextTierLabel(existingTiers: number): string {
  return DEFAULT_TIER_LABELS[existingTiers] ?? `Tier ${existingTiers + 1}`;
}
