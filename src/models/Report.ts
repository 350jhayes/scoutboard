import mongoose, { Schema, type InferSchemaType } from "mongoose";
import { ALL_POSITION_CODES } from "@/lib/players/config";
import { REPORT_LIMITS, skillsFor } from "@/lib/reports/config";
import { invalidSkillKeys, overallGrade } from "@/lib/reports/grades";
import { REPORT_STATUSES, REPORT_STATUS_VALUES } from "@/lib/reports/status";
import { GRADE_MAX, GRADE_MIN } from "@/lib/grades";
import { SPORT_VALUES, type Sport } from "@/lib/sport";

const L = REPORT_LIMITS;

const skillSchema = new Schema(
  {
    key: { type: String, required: true },
    grade: {
      type: Number,
      required: true,
      min: GRADE_MIN,
      max: GRADE_MAX,
      validate: { validator: Number.isInteger, message: "Skill grades are whole numbers" },
    },
  },
  { _id: false },
);

const listItems = {
  type: [{ type: String, trim: true, maxlength: L.listItemLength }],
  default: [],
  validate: {
    validator: (items: string[]) => items.length <= L.listItems,
    message: `At most ${L.listItems} items`,
  },
};

const reviewSchema = new Schema(
  {
    reviewer: { type: Schema.Types.ObjectId, ref: "User", required: true },
    decision: { type: String, enum: [REPORT_STATUSES.APPROVED, REPORT_STATUSES.REJECTED] },
    comment: { type: String, trim: true, maxlength: L.reviewCommentMax, default: "" },
    decidedAt: { type: Date, required: true },
  },
  { _id: false },
);

const reportSchema = new Schema(
  {
    player: { type: Schema.Types.ObjectId, ref: "Player", required: true },
    /** Copied from the player at creation so lists sort and render without a join. */
    playerName: { type: String, required: true },
    sport: { type: String, enum: SPORT_VALUES, required: true },
    /** Position graded: decides which skills the report has. */
    position: { type: String, enum: ALL_POSITION_CODES, required: true },
    author: { type: Schema.Types.ObjectId, ref: "User", required: true },
    status: { type: String, enum: REPORT_STATUS_VALUES, default: REPORT_STATUSES.DRAFT },
    skills: { type: [skillSchema], default: [] },
    /** Derived on validate from the skills (lib/reports/grades). Never set directly. */
    overall: { type: Number, min: GRADE_MIN, max: GRADE_MAX, default: null },
    strengths: listItems,
    weaknesses: listItems,
    summary: { type: String, trim: true, maxlength: L.summaryMax, default: "" },
    comparisonPlayer: { type: Schema.Types.ObjectId, ref: "Player", default: null },
    comparisonNote: { type: String, trim: true, maxlength: L.comparisonNoteMax, default: "" },
    /** The latest review decision. Earlier ones are in the revision history. */
    review: { type: reviewSchema, default: null },
    submittedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    // Every save checks and bumps `version`, so concurrent edits fail instead of
    // overwriting each other (the API also compares the version the client saw).
    versionKey: "version",
    optimisticConcurrency: true,
  },
);

// Lists: everything visible by recency; the review queue; a player's reports; "mine".
reportSchema.index({ status: 1, updatedAt: -1, _id: 1 });
reportSchema.index({ sport: 1, status: 1, updatedAt: -1, _id: 1 });
reportSchema.index({ player: 1, status: 1, updatedAt: -1 });
reportSchema.index({ author: 1, status: 1, updatedAt: -1 });

reportSchema.pre("validate", function () {
  const defs = skillsFor(this.sport as Sport, this.position);
  if (defs.length === 0) {
    this.invalidate("position", `${this.position} is not a ${this.sport.toUpperCase()} position`);
    return;
  }
  const bad = invalidSkillKeys(defs, this.skills);
  if (bad.length)
    this.invalidate("skills", `Unknown skills for ${this.position}: ${bad.join(", ")}`);
  this.overall = overallGrade(defs, this.skills);
});

export type ReportDoc = InferSchemaType<typeof reportSchema>;

function createModel() {
  return mongoose.model("Report", reportSchema);
}

// Type inferred from the schema (a custom versionKey doesn't fit a plain Model<ReportDoc>).
export const Report =
  (mongoose.models.Report as ReturnType<typeof createModel> | undefined) ?? createModel();
