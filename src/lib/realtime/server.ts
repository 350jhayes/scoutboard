import * as Ably from "ably";
import { getEnv } from "@/lib/env";
import { reportBackgroundError } from "@/lib/observability";
import {
  BOARD_EVENTS,
  REALTIME_CONFIG,
  boardChannel,
  browserCapability,
  type BoardDeletedEvent,
  type BoardUpdatedEvent,
} from "@/lib/realtime/events";

/**
 * The only module that holds the Ably API key (server-only). It signs short-lived tokens
 * for browsers and publishes "board changed" events after a save has committed. Without
 * ABLY_API_KEY everything here is a no-op, so boards work exactly as before. Tests replace
 * this module, so they never reach the network.
 */

let rest: Ably.Rest | null = null;

export function realtimeEnabled(): boolean {
  return Boolean(getEnv().ABLY_API_KEY);
}

function getRest(): Ably.Rest {
  rest ??= new Ably.Rest({
    key: getEnv().ABLY_API_KEY,
    httpRequestTimeout: REALTIME_CONFIG.publishTimeoutMs,
  });
  return rest;
}

/**
 * A signed token request for one signed-in user. The browser exchanges it with Ably for a
 * token that can only listen to board channels and join their presence, as this user.
 */
export async function createRealtimeToken(userId: string): Promise<Ably.TokenRequest> {
  return getRest().auth.createTokenRequest({
    clientId: userId,
    capability: browserCapability(),
    ttl: REALTIME_CONFIG.tokenTtlMs,
  });
}

/** Publishing is best effort: the save already succeeded, so a failure is only reported. */
async function publish(boardId: string, name: string, data: unknown): Promise<void> {
  if (!realtimeEnabled()) return;
  try {
    await getRest().channels.get(boardChannel(boardId)).publish(name, data);
  } catch (error) {
    reportBackgroundError(error, "realtime.publish");
  }
}

export function publishBoardUpdated(event: BoardUpdatedEvent): Promise<void> {
  return publish(event.boardId, BOARD_EVENTS.UPDATED, event);
}

export function publishBoardDeleted(event: BoardDeletedEvent): Promise<void> {
  return publish(event.boardId, BOARD_EVENTS.DELETED, event);
}
