import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetEnvCache } from "@/lib/env";

/** Publishing is best effort: Ably being down must never fail a save that committed. */

const ably = vi.hoisted(() => ({ publish: vi.fn(), channel: vi.fn() }));
vi.mock("ably", () => ({
  Rest: class {
    channels = {
      get: (name: string) => {
        ably.channel(name);
        return { publish: ably.publish };
      },
    };
  },
}));
const reported = vi.hoisted(() => vi.fn());
vi.mock("@/lib/observability", () => ({ reportBackgroundError: reported }));

const { publishBoardUpdated, realtimeEnabled } = await import("@/lib/realtime/server");

const event = {
  boardId: "a".repeat(24),
  version: 3,
  change: "rows" as const,
  by: { id: "b".repeat(24), name: "Sam Ortiz" },
};

function setKey(key: string | undefined) {
  if (key) process.env.ABLY_API_KEY = key;
  else delete process.env.ABLY_API_KEY;
  resetEnvCache();
}

beforeEach(() => {
  ably.publish.mockReset();
  ably.channel.mockReset();
  reported.mockReset();
});
afterEach(() => setKey(undefined));

describe("publishBoardUpdated", () => {
  it("does nothing when live collaboration is off", async () => {
    setKey(undefined);
    expect(realtimeEnabled()).toBe(false);
    await publishBoardUpdated(event);
    expect(ably.publish).not.toHaveBeenCalled();
  });

  it("publishes on the board's own channel", async () => {
    setKey("app.key:secret");
    await publishBoardUpdated(event);
    expect(ably.channel).toHaveBeenCalledWith(`board:${event.boardId}`);
    expect(ably.publish).toHaveBeenCalledWith("board.updated", event);
  });

  it("reports a failed publish instead of throwing", async () => {
    setKey("app.key:secret");
    const failure = new Error("Ably unreachable");
    ably.publish.mockRejectedValueOnce(failure);
    await expect(publishBoardUpdated(event)).resolves.toBeUndefined();
    expect(reported).toHaveBeenCalledWith(failure, "realtime.publish");
  });
});
