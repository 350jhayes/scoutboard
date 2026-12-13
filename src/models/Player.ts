import mongoose, { Schema, type InferSchemaType } from "mongoose";
import { GRADE_MAX, GRADE_MIN } from "@/lib/grades";
import {
  ALL_POSITION_CODES,
  CLASS_YEARS,
  MEASUREMENT_KEYS,
  isPositionFor,
  statGroupFor,
} from "@/lib/players/config";
import { buildSearchTokens } from "@/lib/players/search";
import { SPORT_VALUES, type Sport } from "@/lib/sport";

const HEX_COLOR = /^#[0-9a-f]{6}$/i;

const schoolSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    abbr: { type: String, required: true, trim: true, uppercase: true, maxlength: 5 },
    /** Team colors are data (fictional schools), applied via CSS variables, never in code. */
    primaryColor: { type: String, required: true, match: HEX_COLOR },
    secondaryColor: { type: String, required: true, match: HEX_COLOR },
  },
  { _id: false },
);

const measurementsSchema = new Schema(
  Object.fromEntries(MEASUREMENT_KEYS.map((key) => [key, { type: Number, min: 0 }])),
  { _id: false },
);

const seasonSchema = new Schema(
  {
    year: { type: Number, required: true, min: 2000, max: 2100 },
    team: { type: String, required: true, uppercase: true },
    stats: { type: Map, of: Number, default: {} },
  },
  { _id: false },
);

const playerSchema = new Schema(
  {
    sport: { type: String, enum: SPORT_VALUES, required: true },
    firstName: { type: String, required: true, trim: true, maxlength: 40 },
    lastName: { type: String, required: true, trim: true, maxlength: 40 },
    position: { type: String, enum: ALL_POSITION_CODES, required: true },
    school: { type: schoolSchema, required: true },
    classYear: { type: String, enum: CLASS_YEARS, required: true },
    age: { type: Number, min: 17, max: 30 },
    hometown: { type: String, trim: true },
    draftYear: { type: Number, required: true },
    /** null = projected to go undrafted. */
    projectedRound: { type: Number, min: 1, max: 7, default: null },
    /**
     * Consensus grade (1–10): the mean of approved scouting reports' overall grades,
     * recalculated on every approval (lib/reports/service.ts). Equals baselineGrade until
     * the player has an approved report.
     */
    grade: { type: Number, min: GRADE_MIN, max: GRADE_MAX, default: null },
    /** Pre-report board grade, the consensus fallback. */
    baselineGrade: { type: Number, min: GRADE_MIN, max: GRADE_MAX, default: null },
    measurements: { type: measurementsSchema, default: {} },
    seasons: { type: [seasonSchema], default: [] },
    /** Derived on save; see lib/players/search.ts. */
    searchTokens: { type: [String], default: [], select: false },
  },
  { timestamps: true },
);

// Indexes serve the list page's filters and sorts. Each ends in _id for stable pagination.
playerSchema.index({ sport: 1, grade: -1, _id: 1 });
playerSchema.index({ sport: 1, position: 1, grade: -1, _id: 1 });
playerSchema.index({ sport: 1, lastName: 1, firstName: 1, _id: 1 });
playerSchema.index({ searchTokens: 1, sport: 1 }); // palette search (any sport) + list search

playerSchema.pre("validate", function () {
  const sport = this.sport as Sport;
  if (!isPositionFor(sport, this.position)) {
    this.invalidate("position", `${this.position} is not a ${sport.toUpperCase()} position`);
    return;
  }
  const group = statGroupFor(sport, this.position);
  const allowed = new Set(group?.stats.map((s) => s.key));
  this.seasons.forEach((season, i) => {
    for (const key of season.stats?.keys() ?? []) {
      if (!allowed.has(key))
        this.invalidate(`seasons.${i}.stats.${key}`, `Unknown stat "${key}" for ${this.position}`);
    }
  });
});

playerSchema.pre("save", function () {
  this.searchTokens = buildSearchTokens([
    this.firstName,
    this.lastName,
    this.school.name,
    this.school.abbr,
  ]);
});

export type PlayerDoc = InferSchemaType<typeof playerSchema>;

function createModel() {
  return mongoose.model("Player", playerSchema);
}

// Type inferred from the schema (Map-typed stats don't fit a plain Model<PlayerDoc>).
export const Player =
  (mongoose.models.Player as ReturnType<typeof createModel> | undefined) ?? createModel();
