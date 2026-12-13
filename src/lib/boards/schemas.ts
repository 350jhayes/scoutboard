import { z } from "zod";
import { BOARD_LIMITS, WATCHLIST_LIMITS } from "@/lib/boards/config";
import { SPORT_VALUES } from "@/lib/sport";
import { objectIdSchema } from "@/lib/validation/ids";

const B = BOARD_LIMITS;

/** Client-generated tier ids (crypto.randomUUID or similar): short and URL-safe. */
const tierIdSchema = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/, "Invalid tier id");

export const boardRowSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("player"), playerId: objectIdSchema }),
  z.object({
    kind: z.literal("tier"),
    id: tierIdSchema,
    label: z.string().trim().min(1, "Name the tier").max(B.tierLabelMax),
  }),
]);

// The array cap is generous; lib/boards/rows enforces the real per-kind limits.
export const boardRowsSchema = z.array(boardRowSchema).max(B.playersMax + B.tiersMax);

const boardName = z.string().trim().min(1, "Name the board").max(B.nameMax);
const boardDescription = z.string().trim().max(B.descriptionMax);

export const createBoardSchema = z.object({
  name: boardName,
  sport: z.enum(SPORT_VALUES),
  description: boardDescription.default(""),
});
export type CreateBoardInput = z.infer<typeof createBoardSchema>;

/** PUT /api/boards/:id: replace the order (players + tiers). Sends the version it saw. */
export const saveBoardRowsSchema = z.object({
  version: z.number().int().min(0),
  rows: boardRowsSchema,
});
export type SaveBoardRowsInput = z.infer<typeof saveBoardRowsSchema>;

/** PATCH /api/boards/:id: rename or re-describe. */
export const updateBoardSchema = z
  .object({
    version: z.number().int().min(0),
    name: boardName.optional(),
    description: boardDescription.optional(),
  })
  .refine((v) => v.name !== undefined || v.description !== undefined, "Nothing to update");
export type UpdateBoardInput = z.infer<typeof updateBoardSchema>;

export const boardQuerySchema = z.object({
  sport: z.enum(SPORT_VALUES).optional(),
  q: z.string().trim().max(60).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
});
export type BoardQuery = z.infer<typeof boardQuerySchema>;

// ---- Watchlists ----------------------------------------------------------------------

const watchlistName = z.string().trim().min(1, "Name the watchlist").max(WATCHLIST_LIMITS.nameMax);

export const createWatchlistSchema = z.object({
  name: watchlistName,
  shared: z.boolean().default(false),
});
export type CreateWatchlistInput = z.infer<typeof createWatchlistSchema>;

export const updateWatchlistSchema = z
  .object({ name: watchlistName.optional(), shared: z.boolean().optional() })
  .refine((v) => v.name !== undefined || v.shared !== undefined, "Nothing to update");
export type UpdateWatchlistInput = z.infer<typeof updateWatchlistSchema>;

export const watchlistPlayerSchema = z.object({ playerId: objectIdSchema });

export const watchlistPlayerParamsSchema = z.object({
  id: objectIdSchema,
  playerId: objectIdSchema,
});
