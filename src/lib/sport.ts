export const SPORTS = { NFL: "nfl", NBA: "nba" } as const;
export type Sport = (typeof SPORTS)[keyof typeof SPORTS];
export const SPORT_VALUES = Object.values(SPORTS) as [Sport, ...Sport[]];
export const SPORT_LABELS: Record<Sport, string> = { nfl: "NFL", nba: "NBA" };

/** The selected sport lives in a cookie so server components can read it. */
export const SPORT_COOKIE = "sb-sport";
export const DEFAULT_SPORT: Sport = SPORTS.NFL;

export function parseSport(value: string | undefined | null): Sport {
  return (SPORT_VALUES as readonly string[]).includes(value ?? "")
    ? (value as Sport)
    : DEFAULT_SPORT;
}
