/** Client-side preference cookies (UI state only, never auth). */
export const RAIL_COOKIE = "sb-rail";

export function setPreferenceCookie(name: string, value: string): void {
  document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=31536000; samesite=lax`;
}
