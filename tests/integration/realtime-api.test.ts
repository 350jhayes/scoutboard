/**
 * Integration tests for live boards: the token route browsers use to connect, and the
 * "board changed" events the board routes publish. Real routes, a real in-memory MongoDB
 * and real session cookies. Token requests are signed locally, so nothing reaches Ably;
 * publishing is replaced with spies.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DELETE as deleteRoute,
  PATCH as patchRoute,
  PUT as putRoute,
} from "@/app/api/boards/[id]/route";
import { POST as createRoute } from "@/app/api/boards/route";
import { GET as tokenRoute } from "@/app/api/realtime/token/route";
import type { RouteContext } from "@/lib/api/handler";
import { ROLES, type Role } from "@/lib/auth/roles";
import type { BoardDetail } from "@/lib/boards/queries";
import type * as RealtimeServer from "@/lib/realtime/server";
import type { BoardRow } from "@/lib/boards/rows";
import { resetEnvCache } from "@/lib/env";
import { generatePlayers, seedPlayers } from "@/lib/seed/players";
import { SPORTS } from "@/lib/sport";
import { User } from "@/models/User";
import { clearTestDb, startTestDb, stopTestDb } from "../helpers/db";
import { makeRequest, sessionCookie } from "../helpers/session";

const publish = vi.hoisted(() => ({ updated: vi.fn(), deleted: vi.fn() }));
vi.mock("@/lib/realtime/server", async (importOriginal) => ({
  ...(await importOriginal<typeof RealtimeServer>()),
  publishBoardUpdated: publish.updated,
  publishBoardDeleted: publish.deleted,
}));

const FAKE_KEY = "testApp.testKey:not-a-real-secret";
const nfl = generatePlayers()
  .filter((p) => p.sport === SPORTS.NFL)
  .map((p) => String(p._id));

type Actor = { id: string; name: string; cookie: string };
let gm: Actor, coach: Actor;

async function makeActor(label: string, role: Role): Promise<Actor> {
  const name = `Test ${label}`;
  const user = await User.create({ email: `${label}@test.dev`, name, role, passwordHash: "x" });
  const id = String(user._id);
  return { id, name, cookie: await sessionCookie({ id, role }) };
}

const noParams: RouteContext = { params: Promise.resolve({}) };
const idCtx = (id: string): RouteContext => ({ params: Promise.resolve({ id }) });

function setKey(key: string | undefined) {
  if (key) process.env.ABLY_API_KEY = key;
  else delete process.env.ABLY_API_KEY;
  resetEnvCache();
}

async function createBoard(): Promise<BoardDetail> {
  const res = await createRoute(
    makeRequest("/api/boards", {
      method: "POST",
      cookie: gm.cookie,
      body: { name: "Live board", sport: SPORTS.NFL },
    }),
    noParams,
  );
  return ((await res.json()) as { data: BoardDetail }).data;
}

function save(actor: Actor, id: string, version: number, rows: BoardRow[]) {
  return putRoute(
    makeRequest(`/api/boards/${id}`, {
      method: "PUT",
      cookie: actor.cookie,
      body: { version, rows },
    }),
    idCtx(id),
  );
}

beforeAll(startTestDb);
afterAll(stopTestDb);

beforeEach(async () => {
  await clearTestDb();
  await seedPlayers();
  gm = await makeActor("gm-a", ROLES.GM);
  coach = await makeActor("coach-a", ROLES.COACH);
  publish.updated.mockReset();
  publish.deleted.mockReset();
  setKey(FAKE_KEY);
});

afterEach(() => setKey(undefined));

describe("GET /api/realtime/token", () => {
  const getToken = (cookie?: string) =>
    tokenRoute(makeRequest("/api/realtime/token", { cookie }), noParams);

  it("requires a session", async () => {
    expect((await getToken()).status).toBe(401);
  });

  it("is 503 when live collaboration is off", async () => {
    setKey(undefined);
    const res = await getToken(gm.cookie);
    expect(res.status).toBe(503);
    expect((await res.json()).error.code).toBe("SERVICE_UNAVAILABLE");
  });

  it("signs a token bound to the user that can only listen and join presence", async () => {
    const res = await getToken(coach.cookie);
    expect(res.status).toBe(200);
    const token = (await res.json()).data as Record<string, unknown>;
    expect(token).toMatchObject({ keyName: "testApp.testKey", clientId: coach.id });
    expect(JSON.parse(token.capability as string)).toEqual({
      "board:*": ["presence", "subscribe"], // Ably sorts the operations
    });
    expect(token.mac).toEqual(expect.any(String));
    // The secret half of the key never leaves the server.
    expect(JSON.stringify(token)).not.toContain("not-a-real-secret");
  });
});

describe("board change events", () => {
  it("publishes the new version and who saved it, after the save", async () => {
    const board = await createBoard();
    const rows: BoardRow[] = [{ kind: "player", playerId: nfl[0]! }];
    expect((await save(gm, board.id, board.version, rows)).status).toBe(200);
    expect(publish.updated).toHaveBeenCalledExactlyOnceWith({
      boardId: board.id,
      version: board.version + 1,
      change: "rows",
      by: { id: gm.id, name: gm.name },
    });
  });

  it("publishes nothing when a save is stale (409) or not allowed (403)", async () => {
    const board = await createBoard();
    const rows: BoardRow[] = [{ kind: "player", playerId: nfl[0]! }];
    expect((await save(gm, board.id, board.version, rows)).status).toBe(200);
    publish.updated.mockReset();

    expect((await save(gm, board.id, board.version, rows)).status).toBe(409);
    expect((await save(coach, board.id, board.version + 1, rows)).status).toBe(403);
    expect(publish.updated).not.toHaveBeenCalled();
  });

  it("publishes details changes and deletions", async () => {
    const board = await createBoard();
    const res = await patchRoute(
      makeRequest(`/api/boards/${board.id}`, {
        method: "PATCH",
        cookie: gm.cookie,
        body: { version: board.version, name: "Renamed" },
      }),
      idCtx(board.id),
    );
    expect(res.status).toBe(200);
    expect(publish.updated).toHaveBeenCalledWith(
      expect.objectContaining({ boardId: board.id, change: "details" }),
    );

    const del = await deleteRoute(
      makeRequest(`/api/boards/${board.id}`, { method: "DELETE", cookie: gm.cookie }),
      idCtx(board.id),
    );
    expect(del.status).toBe(200);
    expect(publish.deleted).toHaveBeenCalledExactlyOnceWith({
      boardId: board.id,
      by: { id: gm.id, name: gm.name },
    });
  });
});
