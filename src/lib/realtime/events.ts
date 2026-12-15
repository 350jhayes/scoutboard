import { z } from "zod";
import { objectIdSchema } from "@/lib/validation/ids";

/**
 * What travels over the realtime channel for live boards. Pure and shared by the server
 * (which publishes) and the browser (which validates everything it receives).
 *
 * Events carry no board content: only "board X is now at version N, changed by Y". Each
 * open page then fetches the board through the normal API, so what anyone sees is still
 * decided by withApi and the board access rules, never by the channel.
 */

export const REALTIME_CONFIG = {
  /** Lifetime of a browser's token. Ably asks for a new one before it expires. */
  tokenTtlMs: 60 * 60_000,
  /** Server-side publish timeout: a slow realtime service never holds up a save. */
  publishTimeoutMs: 3_000,
  /** How long a row changed by someone else stays highlighted. */
  highlightMs: 2_500,
  /** Longest display name shown in the presence list. */
  nameMax: 80,
} as const;

export const BOARD_CHANNEL_PREFIX = "board:";

export function boardChannel(boardId: string): string {
  return `${BOARD_CHANNEL_PREFIX}${boardId}`;
}

/**
 * Browsers may listen and show who's here on board channels, nothing else. Only the
 * server, with the API key, can publish, so a client can't fake a "board changed" event.
 */
export function browserCapability(): Record<string, ["subscribe", "presence"]> {
  return { [`${BOARD_CHANNEL_PREFIX}*`]: ["subscribe", "presence"] };
}

export const BOARD_EVENTS = { UPDATED: "board.updated", DELETED: "board.deleted" } as const;

const actorSchema = z.object({
  id: objectIdSchema,
  name: z.string().min(1).max(REALTIME_CONFIG.nameMax),
});

export const boardUpdatedSchema = z.object({
  boardId: objectIdSchema,
  version: z.number().int().nonnegative(),
  /** "rows": the order changed. "details": the name or description changed. */
  change: z.enum(["rows", "details"]),
  by: actorSchema,
});
export type BoardUpdatedEvent = z.infer<typeof boardUpdatedSchema>;

export const boardDeletedSchema = z.object({ boardId: objectIdSchema, by: actorSchema });
export type BoardDeletedEvent = z.infer<typeof boardDeletedSchema>;

/** What each open page announces about itself in presence. Validated when read. */
export const presenceDataSchema = z.object({
  name: z.string().min(1).max(REALTIME_CONFIG.nameMax),
});
export type PresenceData = z.infer<typeof presenceDataSchema>;
