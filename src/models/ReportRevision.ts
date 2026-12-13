import mongoose, { Schema, type InferSchemaType } from "mongoose";
import { REPORT_ACTION_VALUES, REPORT_STATUS_VALUES } from "@/lib/reports/status";

/**
 * One row per change to a report (create, edit or workflow transition), with a snapshot
 * of its content at that point. Powers the report's history timeline and makes every
 * grade a reviewer approved recoverable later.
 */
const revisionSchema = new Schema(
  {
    report: { type: Schema.Types.ObjectId, ref: "Report", required: true },
    /** The report's version after this change. */
    version: { type: Number, required: true },
    action: { type: String, enum: REPORT_ACTION_VALUES, required: true },
    actor: { type: Schema.Types.ObjectId, ref: "User", required: true },
    fromStatus: { type: String, enum: REPORT_STATUS_VALUES, default: null },
    toStatus: { type: String, enum: REPORT_STATUS_VALUES, required: true },
    comment: { type: String, default: "" },
    snapshot: {
      skills: { type: [{ key: String, grade: Number, _id: false }], default: [] },
      overall: { type: Number, default: null },
      strengths: { type: [String], default: [] },
      weaknesses: { type: [String], default: [] },
      summary: { type: String, default: "" },
      comparisonPlayer: { type: Schema.Types.ObjectId, ref: "Player", default: null },
      comparisonNote: { type: String, default: "" },
    },
  },
  { timestamps: { createdAt: true, updatedAt: false }, versionKey: false },
);

revisionSchema.index({ report: 1, version: 1 }, { unique: true });

export type ReportRevisionDoc = InferSchemaType<typeof revisionSchema>;

function createModel() {
  return mongoose.model("ReportRevision", revisionSchema);
}

// Type inferred from the schema, like the other models.
export const ReportRevision =
  (mongoose.models.ReportRevision as ReturnType<typeof createModel> | undefined) ?? createModel();
