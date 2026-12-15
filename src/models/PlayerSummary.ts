import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";
import { AI_CONFIG } from "@/lib/ai/config";
import { CONFIDENCE_VALUES } from "@/lib/ai/summary";

/**
 * Cached AI summaries. One document per (player, sourceKey): the key identifies the exact
 * approved reports, prompt and model it came from (lib/ai/summary), so a summary is reused
 * until any of those change. The demo reset leaves this collection alone, and the seed
 * recreates the same reports, so seeded summaries survive the nightly reset.
 */
const playerSummarySchema = new Schema(
  {
    player: { type: Schema.Types.ObjectId, ref: "Player", required: true },
    sourceKey: { type: String, required: true },
    verdict: { type: String, required: true },
    strengths: { type: [String], default: [] },
    concerns: { type: [String], default: [] },
    disagreements: { type: [String], default: [] },
    confidence: { type: String, enum: CONFIDENCE_VALUES, required: true },
    reportCount: { type: Number, required: true },
    /** The model that actually answered (the fallback model, if one ran). */
    model: { type: String, required: true },
    requestedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

playerSummarySchema.index({ player: 1, sourceKey: 1 }, { unique: true });
playerSummarySchema.index(
  { createdAt: 1 },
  { expireAfterSeconds: AI_CONFIG.cacheDays * 24 * 60 * 60 },
);

export type PlayerSummaryDoc = InferSchemaType<typeof playerSummarySchema>;

export const PlayerSummary: Model<PlayerSummaryDoc> =
  (mongoose.models.PlayerSummary as Model<PlayerSummaryDoc> | undefined) ??
  mongoose.model("PlayerSummary", playerSummarySchema);
