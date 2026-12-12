import { SPORTS, type Sport } from "@/lib/sport";

/**
 * Single source of truth for sport-specific player data: positions, the stat columns each
 * position group tracks, and measurements. The Player model, Zod schemas, tables, profile
 * page and seed all read from here.
 */

export type StatFormat = "int" | "dec1" | "pct";
export type StatDef = { key: string; label: string; short: string; format: StatFormat };

export type StatGroupKey = "qb" | "rb" | "rec" | "ol" | "dl" | "lb" | "db" | "bball";

const gp: StatDef = { key: "gp", label: "Games played", short: "GP", format: "int" };

export const STAT_GROUPS: Record<StatGroupKey, { stats: StatDef[]; keyStat: string }> = {
  qb: {
    keyStat: "passYds",
    stats: [
      gp,
      { key: "cmpPct", label: "Completion %", short: "CMP%", format: "pct" },
      { key: "passYds", label: "Passing yards", short: "YDS", format: "int" },
      { key: "passTd", label: "Passing TDs", short: "TD", format: "int" },
      { key: "int", label: "Interceptions", short: "INT", format: "int" },
      { key: "rushYds", label: "Rushing yards", short: "RUSH", format: "int" },
    ],
  },
  rb: {
    keyStat: "rushYds",
    stats: [
      gp,
      { key: "rushAtt", label: "Carries", short: "ATT", format: "int" },
      { key: "rushYds", label: "Rushing yards", short: "YDS", format: "int" },
      { key: "ypc", label: "Yards per carry", short: "YPC", format: "dec1" },
      { key: "rushTd", label: "Rushing TDs", short: "TD", format: "int" },
      { key: "rec", label: "Receptions", short: "REC", format: "int" },
      { key: "recYds", label: "Receiving yards", short: "REC YDS", format: "int" },
    ],
  },
  rec: {
    keyStat: "recYds",
    stats: [
      gp,
      { key: "rec", label: "Receptions", short: "REC", format: "int" },
      { key: "recYds", label: "Receiving yards", short: "YDS", format: "int" },
      { key: "ypr", label: "Yards per reception", short: "YPR", format: "dec1" },
      { key: "recTd", label: "Receiving TDs", short: "TD", format: "int" },
    ],
  },
  ol: {
    keyStat: "starts",
    stats: [
      gp,
      { key: "starts", label: "Starts", short: "GS", format: "int" },
      { key: "sacksAllowed", label: "Sacks allowed", short: "SCK ALW", format: "int" },
      { key: "penalties", label: "Penalties", short: "PEN", format: "int" },
    ],
  },
  dl: {
    keyStat: "sacks",
    stats: [
      gp,
      { key: "tackles", label: "Tackles", short: "TKL", format: "int" },
      { key: "tfl", label: "Tackles for loss", short: "TFL", format: "dec1" },
      { key: "sacks", label: "Sacks", short: "SCK", format: "dec1" },
      { key: "ff", label: "Forced fumbles", short: "FF", format: "int" },
    ],
  },
  lb: {
    keyStat: "tackles",
    stats: [
      gp,
      { key: "tackles", label: "Tackles", short: "TKL", format: "int" },
      { key: "tfl", label: "Tackles for loss", short: "TFL", format: "dec1" },
      { key: "sacks", label: "Sacks", short: "SCK", format: "dec1" },
      { key: "pd", label: "Passes defended", short: "PD", format: "int" },
    ],
  },
  db: {
    keyStat: "pd",
    stats: [
      gp,
      { key: "tackles", label: "Tackles", short: "TKL", format: "int" },
      { key: "int", label: "Interceptions", short: "INT", format: "int" },
      { key: "pd", label: "Passes defended", short: "PD", format: "int" },
    ],
  },
  bball: {
    keyStat: "ppg",
    stats: [
      gp,
      { key: "mpg", label: "Minutes per game", short: "MIN", format: "dec1" },
      { key: "ppg", label: "Points per game", short: "PTS", format: "dec1" },
      { key: "rpg", label: "Rebounds per game", short: "REB", format: "dec1" },
      { key: "apg", label: "Assists per game", short: "AST", format: "dec1" },
      { key: "spg", label: "Steals per game", short: "STL", format: "dec1" },
      { key: "bpg", label: "Blocks per game", short: "BLK", format: "dec1" },
      { key: "fgPct", label: "Field goal %", short: "FG%", format: "pct" },
      { key: "threePct", label: "Three-point %", short: "3P%", format: "pct" },
      { key: "ftPct", label: "Free throw %", short: "FT%", format: "pct" },
    ],
  },
};

export type PositionDef = { code: string; label: string; group: StatGroupKey };

export const POSITIONS: Record<Sport, readonly PositionDef[]> = {
  [SPORTS.NFL]: [
    { code: "QB", label: "Quarterback", group: "qb" },
    { code: "RB", label: "Running back", group: "rb" },
    { code: "WR", label: "Wide receiver", group: "rec" },
    { code: "TE", label: "Tight end", group: "rec" },
    { code: "OT", label: "Offensive tackle", group: "ol" },
    { code: "IOL", label: "Interior offensive line", group: "ol" },
    { code: "EDGE", label: "Edge rusher", group: "dl" },
    { code: "DT", label: "Defensive tackle", group: "dl" },
    { code: "LB", label: "Linebacker", group: "lb" },
    { code: "CB", label: "Cornerback", group: "db" },
    { code: "S", label: "Safety", group: "db" },
  ],
  [SPORTS.NBA]: [
    { code: "PG", label: "Point guard", group: "bball" },
    { code: "SG", label: "Shooting guard", group: "bball" },
    { code: "SF", label: "Small forward", group: "bball" },
    { code: "PF", label: "Power forward", group: "bball" },
    { code: "C", label: "Center", group: "bball" },
  ],
};

/** Every position code across both sports (for Mongoose/Zod enums). */
export const ALL_POSITION_CODES = [
  ...new Set(Object.values(POSITIONS).flatMap((list) => list.map((p) => p.code))),
] as [string, ...string[]];

export function positionDef(sport: Sport, code: string): PositionDef | undefined {
  return POSITIONS[sport].find((p) => p.code === code);
}

export function isPositionFor(sport: Sport, code: string): boolean {
  return positionDef(sport, code) !== undefined;
}

export function statGroupFor(sport: Sport, position: string) {
  const def = positionDef(sport, position);
  return def ? STAT_GROUPS[def.group] : null;
}

// ---- Measurements ----------------------------------------------------------------

export type MeasurementFormat = "height" | "inches" | "lbs" | "seconds";
export type MeasurementDef = {
  key: MeasurementKey;
  label: string;
  short: string;
  format: MeasurementFormat;
  /** For timed drills a lower number is better. */
  lowerIsBetter?: boolean;
};

export const MEASUREMENT_KEYS = [
  "heightIn",
  "weightLb",
  "armIn",
  "handIn",
  "forty",
  "vertical",
  "broad",
  "threeCone",
  "shuttle",
  "wingspanIn",
  "reachIn",
  "laneAgility",
  "sprint",
] as const;
export type MeasurementKey = (typeof MEASUREMENT_KEYS)[number];

const height: MeasurementDef = { key: "heightIn", label: "Height", short: "HT", format: "height" };
const weight: MeasurementDef = { key: "weightLb", label: "Weight", short: "WT", format: "lbs" };

export const MEASUREMENTS: Record<Sport, readonly MeasurementDef[]> = {
  [SPORTS.NFL]: [
    height,
    weight,
    { key: "armIn", label: "Arm length", short: "ARM", format: "inches" },
    { key: "handIn", label: "Hand size", short: "HAND", format: "inches" },
    { key: "forty", label: "40-yard dash", short: "40", format: "seconds", lowerIsBetter: true },
    { key: "vertical", label: "Vertical jump", short: "VERT", format: "inches" },
    { key: "broad", label: "Broad jump", short: "BROAD", format: "inches" },
    {
      key: "threeCone",
      label: "3-cone drill",
      short: "3C",
      format: "seconds",
      lowerIsBetter: true,
    },
    {
      key: "shuttle",
      label: "Short shuttle",
      short: "SHUT",
      format: "seconds",
      lowerIsBetter: true,
    },
  ],
  [SPORTS.NBA]: [
    height,
    weight,
    { key: "wingspanIn", label: "Wingspan", short: "WING", format: "height" },
    { key: "reachIn", label: "Standing reach", short: "REACH", format: "height" },
    { key: "vertical", label: "Max vertical", short: "VERT", format: "inches" },
    {
      key: "laneAgility",
      label: "Lane agility",
      short: "LANE",
      format: "seconds",
      lowerIsBetter: true,
    },
    {
      key: "sprint",
      label: "¾-court sprint",
      short: "SPRINT",
      format: "seconds",
      lowerIsBetter: true,
    },
  ],
};

/** Shown in the profile header card and as the extra list column. */
export const KEY_MEASUREMENTS: Record<Sport, readonly MeasurementKey[]> = {
  [SPORTS.NFL]: ["heightIn", "weightLb", "armIn", "forty"],
  [SPORTS.NBA]: ["heightIn", "weightLb", "wingspanIn", "vertical"],
};

export const LIST_MEASUREMENT: Record<Sport, MeasurementKey> = {
  [SPORTS.NFL]: "forty",
  [SPORTS.NBA]: "wingspanIn",
};

export function measurementDef(sport: Sport, key: MeasurementKey): MeasurementDef | undefined {
  return MEASUREMENTS[sport].find((m) => m.key === key);
}

// ---- Class years and draft ---------------------------------------------------------

export const CLASS_YEARS = ["FR", "SO", "JR", "SR", "GR", "PRO"] as const;
export type ClassYear = (typeof CLASS_YEARS)[number];
export const CLASS_LABELS: Record<ClassYear, string> = {
  FR: "Freshman",
  SO: "Sophomore",
  JR: "Junior",
  SR: "Senior",
  GR: "Graduate",
  PRO: "International pro",
};

export const DRAFT_YEAR = 2027;
export const DRAFT_ROUNDS: Record<Sport, number> = { [SPORTS.NFL]: 7, [SPORTS.NBA]: 2 };
