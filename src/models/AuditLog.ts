import mongoose, { Schema, type InferSchemaType } from "mongoose";
import { AUDIT_ACTION_VALUES, AUDIT_TARGETS } from "@/lib/audit/actions";
import { ROLE_VALUES } from "@/lib/auth/roles";
import { REPORT_STATUS_VALUES } from "@/lib/reports/status";

/**
 * Append-only record of who did what, and when. Written in the same transaction as the
 * change it describes (lib/reports/service.ts), so a report can't be approved without a
 * matching entry. The model refuses updates and deletes; only the demo-data reset clears
 * the collection, through the raw driver.
 */
const auditSchema = new Schema(
  {
    action: { type: String, enum: AUDIT_ACTION_VALUES, required: true },
    actor: { type: Schema.Types.ObjectId, ref: "User", required: true },
    /** Role at the time, since roles can change later. */
    actorRole: { type: String, enum: ROLE_VALUES, required: true },
    targetType: { type: String, enum: Object.values(AUDIT_TARGETS), required: true },
    target: { type: Schema.Types.ObjectId, required: true },
    /** The player the report is about, for the player's history tab. */
    player: { type: Schema.Types.ObjectId, ref: "Player", default: null },
    fromStatus: { type: String, enum: REPORT_STATUS_VALUES, default: null },
    toStatus: { type: String, enum: REPORT_STATUS_VALUES, default: null },
    comment: { type: String, default: "" },
    /** Grade change caused by an approval: the player's consensus before and after. */
    consensusBefore: { type: Number, default: null },
    consensusAfter: { type: Number, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false }, versionKey: false },
);

auditSchema.index({ targetType: 1, target: 1, createdAt: 1 });
auditSchema.index({ player: 1, createdAt: -1 });
auditSchema.index({ createdAt: -1 });

function appendOnly(): never {
  throw new Error("Audit log entries can't be changed or deleted");
}
for (const op of [
  "updateOne",
  "updateMany",
  "findOneAndUpdate",
  "replaceOne",
  "findOneAndReplace",
  "deleteOne",
  "deleteMany",
  "findOneAndDelete",
] as const) {
  auditSchema.pre(op, appendOnly);
}
auditSchema.pre("save", function () {
  if (!this.isNew) appendOnly();
});

export type AuditLogDoc = InferSchemaType<typeof auditSchema>;

function createModel() {
  return mongoose.model("AuditLog", auditSchema);
}

// Type inferred from the schema, like the other models.
export const AuditLog =
  (mongoose.models.AuditLog as ReturnType<typeof createModel> | undefined) ?? createModel();
