import { createHash } from "node:crypto";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db/connect";
import {
  DRAFT_YEAR,
  POSITIONS,
  type ClassYear,
  type MeasurementKey,
  type StatGroupKey,
} from "@/lib/players/config";
import { buildSearchTokens } from "@/lib/players/search";
import {
  CLUBS,
  FIRST_NAMES,
  HOMETOWNS,
  LAST_NAMES,
  SCHOOLS,
  type SeedSchool,
} from "@/lib/seed/catalog";
import { clamp, createRandom, type Random } from "@/lib/seed/random";
import { SPORTS, type Sport } from "@/lib/sport";
import { Player } from "@/models/Player";

export const PLAYER_SEED = 2027;
const LATEST_SEASON = DRAFT_YEAR - 1;

/** How many prospects to generate per position. */
export const POSITION_COUNTS: Record<Sport, Record<string, number>> = {
  [SPORTS.NFL]: { QB: 8, RB: 8, WR: 12, TE: 6, OT: 8, IOL: 8, EDGE: 10, DT: 8, LB: 8, CB: 8, S: 6 },
  [SPORTS.NBA]: { PG: 12, SG: 12, SF: 12, PF: 12, C: 12 },
};

export type SeedPlayer = {
  _id: Types.ObjectId;
  sport: Sport;
  firstName: string;
  lastName: string;
  position: string;
  school: SeedSchool;
  classYear: ClassYear;
  age: number;
  hometown: string;
  draftYear: number;
  projectedRound: number | null;
  grade: number;
  baselineGrade: number;
  measurements: Partial<Record<MeasurementKey, number>>;
  seasons: { year: number; team: string; stats: Record<string, number> }[];
  searchTokens: string[];
};

type Range = readonly [number, number];

// [height, weight, 40, vertical, broad, 3-cone, shuttle]
const NFL_RANGES: Record<string, readonly [Range, Range, Range, Range, Range, Range, Range]> = {
  QB: [
    [73, 78],
    [208, 235],
    [4.55, 4.95],
    [29, 36],
    [108, 122],
    [6.85, 7.25],
    [4.15, 4.45],
  ],
  RB: [
    [68, 73],
    [195, 225],
    [4.35, 4.62],
    [33, 41],
    [118, 130],
    [6.8, 7.2],
    [4.05, 4.35],
  ],
  WR: [
    [69, 76],
    [175, 215],
    [4.3, 4.58],
    [34, 42],
    [120, 134],
    [6.7, 7.1],
    [4.0, 4.35],
  ],
  TE: [
    [75, 79],
    [240, 262],
    [4.5, 4.85],
    [31, 38],
    [114, 126],
    [6.95, 7.35],
    [4.2, 4.5],
  ],
  OT: [
    [77, 80],
    [305, 330],
    [4.95, 5.35],
    [25, 32],
    [100, 112],
    [7.4, 7.9],
    [4.55, 4.9],
  ],
  IOL: [
    [74, 78],
    [300, 325],
    [5.0, 5.4],
    [25, 31],
    [98, 110],
    [7.45, 7.95],
    [4.6, 4.95],
  ],
  EDGE: [
    [74, 78],
    [245, 270],
    [4.5, 4.8],
    [32, 39],
    [116, 128],
    [6.9, 7.3],
    [4.2, 4.5],
  ],
  DT: [
    [73, 77],
    [290, 320],
    [4.8, 5.2],
    [27, 34],
    [104, 116],
    [7.3, 7.75],
    [4.45, 4.8],
  ],
  LB: [
    [72, 76],
    [225, 245],
    [4.48, 4.75],
    [32, 39],
    [116, 128],
    [6.85, 7.2],
    [4.15, 4.45],
  ],
  CB: [
    [69, 74],
    [180, 200],
    [4.3, 4.52],
    [35, 42],
    [122, 134],
    [6.7, 7.05],
    [4.0, 4.3],
  ],
  S: [
    [70, 74],
    [195, 215],
    [4.38, 4.6],
    [34, 40],
    [118, 130],
    [6.75, 7.1],
    [4.05, 4.35],
  ],
};

// [height, weight, lane agility, 3/4 sprint, max vertical]
const NBA_RANGES: Record<string, readonly [Range, Range, Range, Range, Range]> = {
  PG: [
    [72, 76],
    [175, 195],
    [10.6, 11.3],
    [3.1, 3.28],
    [34, 42],
  ],
  SG: [
    [75, 78],
    [185, 205],
    [10.8, 11.5],
    [3.12, 3.3],
    [33, 41],
  ],
  SF: [
    [77, 80],
    [200, 220],
    [11.0, 11.7],
    [3.18, 3.36],
    [32, 39],
  ],
  PF: [
    [79, 82],
    [215, 235],
    [11.2, 11.9],
    [3.22, 3.4],
    [30, 37],
  ],
  C: [
    [81, 85],
    [235, 260],
    [11.4, 12.3],
    [3.28, 3.48],
    [27, 34],
  ],
};

const INTL_HOMETOWNS = [
  "Valmora, Spain",
  "Kestrel Bay, Australia",
  "Nordhavn, Denmark",
  "Vilnor, Lithuania",
  "Aldmark, Sweden",
];

function stableId(key: string): Types.ObjectId {
  return new Types.ObjectId(createHash("sha1").update(key).digest("hex").slice(0, 24));
}

const roundTo = (value: number, step: number) => Math.round(value / step) * step;
const one = (value: number) => Number(value.toFixed(1));

/** Position in a range: 0 = low end, 1 = high end. */
const lerp = ([lo, hi]: Range, t: number) => lo + (hi - lo) * clamp(t, 0, 1);

function projectRound(sport: Sport, grade: number): number | null {
  if (sport === SPORTS.NBA) return grade >= 7.5 ? 1 : grade >= 6 ? 2 : null;
  const cutoffs = [8.5, 7.8, 7.2, 6.6, 6.0, 5.4, 4.8];
  const index = cutoffs.findIndex((c) => grade >= c);
  return index === -1 ? null : index + 1;
}

function pickClassYear(sport: Sport, rng: Random): ClassYear {
  const roll = rng.next();
  if (sport === SPORTS.NFL)
    return roll < 0.05 ? "SO" : roll < 0.45 ? "JR" : roll < 0.85 ? "SR" : "GR";
  return roll < 0.35 ? "FR" : roll < 0.6 ? "SO" : roll < 0.75 ? "JR" : roll < 0.85 ? "SR" : "PRO";
}

const SEASON_COUNT: Record<ClassYear, number> = { FR: 1, SO: 2, JR: 3, SR: 4, GR: 4, PRO: 3 };
const BASE_AGE: Record<ClassYear, number> = { FR: 19, SO: 20, JR: 21, SR: 22, GR: 23, PRO: 19 };

function nflMeasurements(position: string, athletic: number, rng: Random) {
  const [h, w, forty, vert, broad, cone, shuttle] = NFL_RANGES[position]!;
  const heightIn = roundTo(lerp(h, 0.5 + 0.25 * rng.gaussian()), 0.125);
  const weightLb = Math.round(lerp(w, 0.5 + 0.25 * rng.gaussian()));
  const noisy = () => clamp(athletic + 0.12 * rng.gaussian(), 0, 1);
  const drill = (value: number) => (rng.chance(0.15) ? undefined : value); // some skip drills

  return {
    heightIn,
    weightLb,
    armIn: roundTo(30 + (heightIn - 68) * 0.4 + 0.4 * rng.gaussian(), 0.125),
    handIn: roundTo(clamp(9 + (weightLb - 180) / 150 + 0.25 * rng.gaussian(), 8.5, 10.75), 0.125),
    forty: drill(Number(lerp(forty, 1 - noisy()).toFixed(2))),
    vertical: drill(roundTo(lerp(vert, noisy()), 0.5)),
    broad: drill(Math.round(lerp(broad, noisy()))),
    threeCone: drill(Number(lerp(cone, 1 - noisy()).toFixed(2))),
    shuttle: drill(Number(lerp(shuttle, 1 - noisy()).toFixed(2))),
  };
}

function nbaMeasurements(position: string, athletic: number, talent: number, rng: Random) {
  const [h, w, lane, sprint, vert] = NBA_RANGES[position]!;
  const heightIn = roundTo(lerp(h, 0.5 + 0.25 * rng.gaussian()), 0.25);
  const wingspanIn = roundTo(heightIn + clamp(2 + 3 * talent + 1.2 * rng.gaussian(), 0, 8), 0.25);
  const noisy = () => clamp(athletic + 0.12 * rng.gaussian(), 0, 1);
  return {
    heightIn,
    weightLb: Math.round(lerp(w, 0.5 + 0.25 * rng.gaussian())),
    wingspanIn,
    reachIn: roundTo(heightIn * 1.3 + (wingspanIn - heightIn) * 0.5, 0.5),
    vertical: roundTo(lerp(vert, noisy()), 0.5),
    laneAgility: Number(lerp(lane, 1 - noisy()).toFixed(2)),
    sprint: Number(lerp(sprint, 1 - noisy()).toFixed(2)),
  };
}

/** One season's stats. `m` scales production: ~0.4 (raw freshman) to ~1.5 (elite senior). */
function seasonStats(
  group: StatGroupKey,
  position: string,
  m: number,
  talent: number,
  rng: Random,
): Record<string, number> {
  const gp = group === "bball" ? rng.int(25, 36) : rng.int(10, 13);
  const n = () => 1 + 0.1 * rng.gaussian();
  switch (group) {
    case "qb":
      return {
        gp,
        cmpPct: one(clamp(56 + 12 * talent + 2 * rng.gaussian(), 50, 75)),
        passYds: Math.round((1500 + 2600 * m) * n()),
        passTd: Math.round((12 + 22 * m) * n()),
        int: Math.round(clamp(14 - 8 * talent + 2 * rng.gaussian(), 2, 18)),
        rushYds: Math.round(50 + 450 * rng.next()),
      };
    case "rb": {
      const rushAtt = Math.round((120 + 150 * m) * n());
      const ypc = one(clamp(4.2 + 2.2 * talent + 0.4 * rng.gaussian(), 3.5, 7.5));
      const rec = Math.round(10 + 25 * rng.next());
      return {
        gp,
        rushAtt,
        rushYds: Math.round(rushAtt * ypc),
        ypc,
        rushTd: Math.round((5 + 12 * m) * n()),
        rec,
        recYds: Math.round(rec * (7 + 5 * rng.next())),
      };
    }
    case "rec": {
      const scale = position === "TE" ? 0.65 : 1;
      const rec = Math.round((30 + 55 * m) * scale * n());
      const ypr = one(11 + 6 * rng.next());
      return {
        gp,
        rec,
        recYds: Math.round(rec * ypr),
        ypr,
        recTd: Math.round((3 + 10 * m) * scale * n()),
      };
    }
    case "ol":
      return {
        gp,
        starts: Math.min(gp, Math.round(gp * clamp(0.55 + 0.45 * m, 0, 1))),
        sacksAllowed: Math.round(clamp(5 - 4 * talent + 1.2 * rng.gaussian(), 0, 9)),
        penalties: Math.round(clamp(7 - 4 * talent + 1.5 * rng.gaussian(), 0, 12)),
      };
    case "dl": {
      const edge = position === "EDGE";
      return {
        gp,
        tackles: Math.round((25 + 30 * m) * n()),
        tfl: one((5 + 12 * m) * n()),
        sacks: one((edge ? 2 + 10 * m : 1 + 6 * m) * n()),
        ff: rng.int(0, Math.round(1 + 3 * m)),
      };
    }
    case "lb":
      return {
        gp,
        tackles: Math.round((55 + 60 * m) * n()),
        tfl: one((4 + 9 * m) * n()),
        sacks: one((1 + 5 * m) * n()),
        pd: rng.int(1, Math.round(2 + 5 * m)),
      };
    case "db":
      return {
        gp,
        tackles: Math.round((30 + 35 * m) * n()),
        int: rng.int(0, Math.round(1 + 4 * m)),
        pd: Math.round((4 + 12 * m) * n()),
      };
    case "bball": {
      const guard = position === "PG" || position === "SG";
      const big = position === "PF" || position === "C";
      const mpg = one(clamp(16 + 14 * m * n(), 12, 35));
      const minutes = mpg / 30;
      return {
        gp,
        mpg,
        ppg: one(clamp((4 + 11 * m) * minutes * n(), 2, 25)),
        rpg: one(
          clamp((big ? 5 + 4 * m : guard ? 2.2 + 1.8 * m : 3.5 + 2.5 * m) * minutes * n(), 1, 13),
        ),
        apg: one(
          clamp(
            (position === "PG" ? 2.5 + 3.5 * m : guard ? 1.5 + 1.8 * m : 0.8 + 1.2 * m) *
              minutes *
              n(),
            0.3,
            9,
          ),
        ),
        spg: one(clamp((0.5 + 1.2 * m) * n(), 0.2, 2.8)),
        bpg: one(clamp((big ? 0.8 + 2 * m : 0.1 + 0.6 * m) * n(), 0, 4)),
        fgPct: one(clamp((big ? 50 + 8 * talent : 41 + 7 * talent) + 2 * rng.gaussian(), 35, 66)),
        threePct: one(
          clamp((big ? 22 + 10 * talent : 30 + 10 * talent) + 3 * rng.gaussian(), 15, 45),
        ),
        ftPct: one(clamp(62 + 22 * talent + 4 * rng.gaussian(), 50, 92)),
      };
    }
  }
}

/** Generates the full synthetic draft class. Pure and deterministic for a given seed. */
export function generatePlayers(seed: number = PLAYER_SEED): SeedPlayer[] {
  const rng = createRandom(seed);
  const usedNames = new Set<string>();
  const players: SeedPlayer[] = [];

  for (const sport of [SPORTS.NFL, SPORTS.NBA] as const) {
    let index = 0;
    for (const position of POSITIONS[sport]) {
      const count = POSITION_COUNTS[sport][position.code] ?? 0;
      for (let i = 0; i < count; i++, index++) {
        let firstName: string;
        let lastName: string;
        do {
          firstName = rng.pick(FIRST_NAMES);
          lastName = rng.pick(LAST_NAMES);
        } while (usedNames.has(`${firstName} ${lastName}`));
        usedNames.add(`${firstName} ${lastName}`);

        const talent = clamp(0.5 + 0.18 * rng.gaussian(), 0.05, 0.98);
        const athletic = clamp(0.5 + 0.6 * (talent - 0.5) + 0.15 * rng.gaussian(), 0, 1);
        const grade = Number(clamp(2.5 + talent * 7.5 + 0.3 * rng.gaussian(), 1, 10).toFixed(1));
        const classYear = pickClassYear(sport, rng);
        const school = classYear === "PRO" ? rng.pick(CLUBS) : rng.pick(SCHOOLS);
        const transferSchool = classYear === "GR" && rng.chance(0.35) ? rng.pick(SCHOOLS) : null;

        const seasonCount = SEASON_COUNT[classYear];
        const seasons = Array.from({ length: seasonCount }, (_, s) => {
          const progress = 0.55 + 0.45 * ((s + 1) / seasonCount);
          const m = progress * (0.6 + 0.8 * talent) * (1 + 0.1 * rng.gaussian());
          const team = transferSchool && s < seasonCount - 1 ? transferSchool.abbr : school.abbr;
          return {
            year: LATEST_SEASON - (seasonCount - 1 - s),
            team,
            stats: seasonStats(position.group, position.code, m, talent, rng),
          };
        });

        const measurements =
          sport === SPORTS.NFL
            ? nflMeasurements(position.code, athletic, rng)
            : nbaMeasurements(position.code, athletic, talent, rng);

        players.push({
          _id: stableId(`player:${sport}:${index}`),
          sport,
          firstName,
          lastName,
          position: position.code,
          school,
          classYear,
          age: BASE_AGE[classYear] + rng.int(0, 1) + (classYear === "PRO" ? rng.int(0, 2) : 0),
          hometown: classYear === "PRO" ? rng.pick(INTL_HOMETOWNS) : rng.pick(HOMETOWNS),
          draftYear: DRAFT_YEAR,
          projectedRound: projectRound(sport, grade),
          grade,
          baselineGrade: grade,
          measurements: Object.fromEntries(
            Object.entries(measurements).filter(([, v]) => v !== undefined),
          ) as Partial<Record<MeasurementKey, number>>,
          seasons,
          searchTokens: buildSearchTokens([firstName, lastName, school.name, school.abbr]),
        });
      }
    }
  }
  return players;
}

/** Replaces all players with the generated class. IDs are stable across resets. */
export async function seedPlayers(seed: number = PLAYER_SEED): Promise<number> {
  await connectDB();
  await Player.syncIndexes();
  const players = generatePlayers(seed);
  await Player.deleteMany({});
  await Player.insertMany(players); // runs schema validation, including the stat/position checks
  return players.length;
}
