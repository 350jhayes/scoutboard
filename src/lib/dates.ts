const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const DATE = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});
const DATE_TIME = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "UTC",
  timeZoneName: "short",
});

/**
 * "just now", "5m ago", "3h ago", "4d ago", then a date. Takes `now` explicitly so a
 * server-rendered client component shows the same text on the server and in the
 * browser (no hydration mismatch): pages pass their render time down.
 */
export function formatAgo(iso: string, now: string | Date): string {
  const diff = new Date(now).getTime() - new Date(iso).getTime();
  if (diff < MINUTE) return "just now";
  if (diff < HOUR) return `${Math.floor(diff / MINUTE)}m ago`;
  if (diff < DAY) return `${Math.floor(diff / HOUR)}h ago`;
  if (diff < 30 * DAY) return `${Math.floor(diff / DAY)}d ago`;
  return DATE.format(new Date(iso));
}

/** Full timestamp for tooltips and timelines, in UTC so every viewer sees the same. */
export function formatDateTime(iso: string): string {
  return DATE_TIME.format(new Date(iso));
}
