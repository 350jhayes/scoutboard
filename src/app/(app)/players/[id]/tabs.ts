/**
 * Lives outside PlayerTabsClient.tsx on purpose: values exported from a "use client"
 * module become client references when imported by a server component, so the page
 * couldn't use them as plain data.
 */
export const PLAYER_TABS = ["stats", "reports", "history"] as const;
export type PlayerTab = (typeof PLAYER_TABS)[number];

export function parsePlayerTab(value: string | undefined): PlayerTab {
  return PLAYER_TABS.includes(value as PlayerTab) ? (value as PlayerTab) : "stats";
}
