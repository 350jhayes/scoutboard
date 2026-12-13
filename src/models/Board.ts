import mongoose, { Schema, type InferSchemaType } from "mongoose";
import { BOARD_LIMITS } from "@/lib/boards/config";
import { rowIssues, type BoardRow } from "@/lib/boards/rows";
import { SPORT_VALUES } from "@/lib/sport";

const B = BOARD_LIMITS;

/**
 * One row of the board, in display order: either a player or a tier divider. Rank and
 * tier aren't stored; they're derived from position (lib/boards/rows).
 */
const rowSchema = new Schema(
  {
    kind: { type: String, enum: ["player", "tier"], required: true },
    player: { type: Schema.Types.ObjectId, ref: "Player", default: undefined },
    tierId: { type: String, default: undefined },
    label: { type: String, trim: true, maxlength: B.tierLabelMax, default: undefined },
  },
  { _id: false },
);

const boardSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: B.nameMax },
    description: { type: String, trim: true, maxlength: B.descriptionMax, default: "" },
    sport: { type: String, enum: SPORT_VALUES, required: true },
    owner: { type: Schema.Types.ObjectId, ref: "User", required: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    rows: { type: [rowSchema], default: [] },
  },
  {
    timestamps: true,
    // Whole-order saves check and bump `version`: two people dragging at once get a 409
    // instead of silently overwriting each other (see ADR 0007).
    versionKey: "version",
    optimisticConcurrency: true,
  },
);

boardSchema.index({ sport: 1, updatedAt: -1, _id: 1 });

/** Stored row → the shape lib/boards/rows works with. */
export function toBoardRow(row: {
  kind: string;
  player?: unknown;
  tierId?: string | null;
  label?: string | null;
}): BoardRow {
  return row.kind === "player"
    ? { kind: "player", playerId: String(row.player) }
    : { kind: "tier", id: row.tierId ?? "", label: row.label ?? "" };
}

/** lib/boards/rows shape → stored row. */
export function fromBoardRow(row: BoardRow) {
  return row.kind === "player"
    ? { kind: "player" as const, player: new mongoose.Types.ObjectId(row.playerId) }
    : { kind: "tier" as const, tierId: row.id, label: row.label };
}

boardSchema.pre("validate", function () {
  const issues = rowIssues(this.rows.map(toBoardRow));
  if (issues.length) this.invalidate("rows", issues.join("; "));
});

export type BoardDoc = InferSchemaType<typeof boardSchema>;

function createModel() {
  return mongoose.model("Board", boardSchema);
}

export const Board =
  (mongoose.models.Board as ReturnType<typeof createModel> | undefined) ?? createModel();
