import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";
import { WATCHLIST_LIMITS } from "@/lib/boards/config";

const W = WATCHLIST_LIMITS;

const entrySchema = new Schema(
  {
    player: { type: Schema.Types.ObjectId, ref: "Player", required: true },
    addedAt: { type: Date, required: true },
  },
  { _id: false },
);

/**
 * A person's list of players to follow. Private by default; `shared` makes it visible
 * (read-only) to all staff. Adds and removes are atomic ($push / $pull), so watchlists
 * don't need version checks the way boards do.
 */
const watchlistSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: W.nameMax },
    owner: { type: Schema.Types.ObjectId, ref: "User", required: true },
    shared: { type: Boolean, default: false },
    /** The list behind the profile "Watch" button. Exactly one per user. */
    isDefault: { type: Boolean, default: false },
    players: {
      type: [entrySchema],
      default: [],
      validate: {
        validator: (items: unknown[]) => items.length <= W.playersMax,
        message: `A watchlist holds at most ${W.playersMax} players`,
      },
    },
  },
  { timestamps: true },
);

watchlistSchema.index({ owner: 1, updatedAt: -1 });
watchlistSchema.index({ shared: 1, updatedAt: -1 });
// One default list per user, even if two requests create it at the same moment.
watchlistSchema.index(
  { owner: 1 },
  { unique: true, partialFilterExpression: { isDefault: true }, name: "one_default_per_owner" },
);

export type WatchlistDoc = InferSchemaType<typeof watchlistSchema>;

export const Watchlist: Model<WatchlistDoc> =
  (mongoose.models.Watchlist as Model<WatchlistDoc> | undefined) ??
  mongoose.model("Watchlist", watchlistSchema);
