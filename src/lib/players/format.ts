import type { MeasurementFormat, StatFormat } from "@/lib/players/config";

const EMPTY = "–";

const EIGHTHS = ["", "⅛", "¼", "⅜", "½", "⅝", "¾", "⅞"];

/** 9.125 → "9⅛": whole number plus the nearest eighth, the way scouts write it. */
export function formatInches(inches: number): string {
  const eighths = Math.round(inches * 8);
  return `${Math.floor(eighths / 8)}${EIGHTHS[eighths % 8]}`;
}

/** 75.5 → 6'3½" */
export function formatHeight(inches: number): string {
  const eighths = Math.round(inches * 8);
  const feet = Math.floor(eighths / 96);
  return `${feet}'${formatInches((eighths - feet * 96) / 8)}"`;
}

export function formatMeasurement(
  value: number | null | undefined,
  format: MeasurementFormat,
): string {
  if (value == null || !Number.isFinite(value)) return EMPTY;
  switch (format) {
    case "height":
      return formatHeight(value);
    case "inches":
      return `${formatInches(value)}"`;
    case "lbs":
      return `${Math.round(value)} lb`;
    case "seconds":
      return `${value.toFixed(2)}s`;
  }
}

/** Percentages are stored as 0–100 numbers (e.g. 64.2). */
export function formatStat(value: number | null | undefined, format: StatFormat): string {
  if (value == null || !Number.isFinite(value)) return EMPTY;
  switch (format) {
    case "int":
      return Math.round(value).toLocaleString("en-US");
    case "dec1":
      return value.toFixed(1);
    case "pct":
      return `${value.toFixed(1)}%`;
  }
}

export function fullName(p: { firstName: string; lastName: string }): string {
  return `${p.firstName} ${p.lastName}`;
}

export function formatRound(round: number | null | undefined): string {
  return round == null ? "Undrafted" : `Rd ${round}`;
}
