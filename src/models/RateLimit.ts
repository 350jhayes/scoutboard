import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

/**
 * Fixed-window rate-limit counters. One document per (policy, identifier, window).
 * MongoDB's TTL monitor deletes documents after expiresAt, so the collection stays small.
 */
const rateLimitSchema = new Schema({
  key: { type: String, required: true, unique: true },
  count: { type: Number, required: true, default: 0 },
  expiresAt: { type: Date, required: true },
});

rateLimitSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export type RateLimitDoc = InferSchemaType<typeof rateLimitSchema>;

export const RateLimit: Model<RateLimitDoc> =
  (mongoose.models.RateLimit as Model<RateLimitDoc> | undefined) ??
  mongoose.model("RateLimit", rateLimitSchema);
