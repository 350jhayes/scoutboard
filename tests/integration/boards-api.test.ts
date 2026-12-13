/**
 * Integration tests for the boards API: role enforcement, whole-order saves, validation
 * against the board's sport, optimistic concurrency and delete rights. Real routes, a
 * real in-memory MongoDB and real Auth.js session cookies.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  DELETE as deleteRoute,
  GET as getRoute,
  PATCH as patchRoute,
  PUT as putRoute,
} from "@/app/api/boards/[id]/route";
import { GET as listRoute, POST as createRoute } from "@/app/api/boards/route";
import type { RouteContext } from "@/lib/api/handler";
import { ROLES, type Role } from "@/lib/auth/roles";
import type { BoardRow } from "@/lib/boards/rows";
import type { BoardDetail, BoardSummary } from "@/lib/boards/queries";
import { generatePlayers, seedPlayers } from "@/lib/seed/players";
import { SPORTS } from "@/lib/sport";
import { Board } from "@/models/Board";
import { User } from "@/models/User";
import { clearTestDb, startTestDb, stopTestDb } from "../helpers/db";
import { makeRequest, sessionCookie } from "../helpers/session";

const players = generatePlayers();
const nfl = players.filter((p) => p.sport === SPORTS.NFL).map((p) => String(p._id));
const nba = players.filter((p) => p.sport === SPORTS.NBA).map((p) => String(p._id));

type Actor = { id: string; cookie: string; role: Role };
let scout: Actor, analyst: Actor, coach: Actor, gm: Actor, gm2: Actor, admin: Actor;

const noParams: RouteContext = { params: Promise.resolve({}) };
const idCtx = (id: string): RouteContext => ({ params: Promise.resolve({ id }) });

async function makeActor(label: string, role: Role): Promise<Actor> {
  const user = await User.create({
    email: `${label}@test.dev`,
    name: `Test ${label}`,
    role,
    passwordHash: "x",
  });
  const id = String(user._id);
  return { id, role, cookie: await sessionCookie({ id, role }) };
}

beforeAll(startTestDb);
afterAll(stopTestDb);

beforeEach(async () => {
  await clearTestDb();
  await seedPlayers();
  scout = await makeActor("scout-a", ROLES.SCOUT);
  analyst = await makeActor("analyst-a", ROLES.ANALYST);
  coach = await makeActor("coach-a", ROLES.COACH);
  gm = await makeActor("gm-a", ROLES.GM);
  gm2 = await makeActor("gm-b", ROLES.GM);
  admin = await makeActor("admin-a", ROLES.ADMIN);
});

// ---- Request helpers -----------------------------------------------------------------

async function create(actor: Actor, body: Record<string, unknown> = {}) {
  return createRoute(
    makeRequest("/api/boards", {
      method: "POST",
      cookie: actor.cookie,
      body: { name: "Test board", sport: SPORTS.NFL, ...body },
    }),
    noParams,
  );
}

async function createBoard(actor: Actor = gm, body: Record<string, unknown> = {}) {
  const res = await create(actor, body);
  expect(res.status).toBe(201);
  return (await res.json()).data as BoardDetail;
}

async function save(actor: Actor, id: string, rows: BoardRow[], version?: number) {
  const v = version ?? (await currentVersion(id));
  return putRoute(
    makeRequest(`/api/boards/${id}`, {
      method: "PUT",
      cookie: actor.cookie,
      body: { version: v, rows },
    }),
    idCtx(id),
  );
}

async function get(actor: Actor, id: string) {
  return getRoute(makeRequest(`/api/boards/${id}`, { cookie: actor.cookie }), idCtx(id));
}

async function currentVersion(id: string): Promise<number> {
  const doc = await Board.findById(id).select("version").lean();
  return (doc as { version?: number } | null)?.version ?? 0;
}

const players3: BoardRow[] = [
  { kind: "tier", id: "t1", label: "Tier 1" },
  { kind: "player", playerId: nfl[0]! },
  { kind: "player", playerId: nfl[1]! },
  { kind: "tier", id: "t2", label: "Tier 2" },
  { kind: "player", playerId: nfl[2]! },
];

// ---- Tests ---------------------------------------------------------------------------

describe("creating boards", () => {
  it("lets GMs, analysts and admins create boards", async () => {
    for (const actor of [gm, analyst, admin]) {
      const board = await createBoard(actor, { name: `${actor.role} board` });
      expect(board).toMatchObject({ sport: SPORTS.NFL, ownerId: actor.id, rows: [], version: 0 });
    }
  });

  it("forbids scouts and coaches", async () => {
    expect((await create(scout)).status).toBe(403);
    expect((await create(coach)).status).toBe(403);
    expect(await Board.countDocuments()).toBe(0);
  });

  it("validates the body", async () => {
    const res = await create(gm, { name: "  ", sport: "nhl" });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(Object.keys(body.error.details.fieldErrors).sort()).toEqual(["name", "sport"]);
  });

  it("requires a session", async () => {
    const res = await createRoute(
      makeRequest("/api/boards", { method: "POST", body: { name: "x", sport: SPORTS.NFL } }),
      noParams,
    );
    expect(res.status).toBe(401);
  });
});

describe("reading boards", () => {
  it("every role can list and open boards", async () => {
    const board = await createBoard();
    await save(gm, board.id, players3);
    for (const actor of [scout, coach, analyst]) {
      const list = await listRoute(makeRequest("/api/boards", { cookie: actor.cookie }), noParams);
      expect(list.status).toBe(200);
      expect(((await list.json()).data as BoardSummary[]).map((b) => b.id)).toEqual([board.id]);
      expect((await get(actor, board.id)).status).toBe(200);
    }
  });

  it("filters by sport and searches by name", async () => {
    await createBoard(gm, { name: "Edge rushers" });
    await createBoard(gm, { name: "Lottery", sport: SPORTS.NBA });
    const list = async (qs: string) =>
      (
        (
          await (
            await listRoute(makeRequest(`/api/boards?${qs}`, { cookie: scout.cookie }), noParams)
          ).json()
        ).data as BoardSummary[]
      ).map((b) => b.name);
    expect(await list("sport=nba")).toEqual(["Lottery"]);
    expect(await list("q=edge")).toEqual(["Edge rushers"]);
    expect(await list("q=(")).toEqual([]); // regex characters are escaped
  });

  it("returns ranks' inputs: consensus rank and approved report counts", async () => {
    const board = await createBoard();
    const res = await save(gm, board.id, players3);
    const detail = (await res.json()).data as BoardDetail;
    const first = detail.players[nfl[0]!]!;
    expect(first.consensusRank).toBeGreaterThan(0);
    expect(first.approvedReports).toBe(0);
    expect(detail.playerCount).toBe(3);
    expect(detail.tierCount).toBe(2);
  });

  it("404s unknown boards and 400s malformed ids", async () => {
    expect((await get(gm, "64b7f0c2a1b2c3d4e5f60718")).status).toBe(404);
    expect((await get(gm, "nope")).status).toBe(400);
  });
});

describe("saving the order", () => {
  it("saves rows, bumps the version and records who edited", async () => {
    const board = await createBoard(analyst);
    const res = await save(gm, board.id, players3, 0);
    expect(res.status).toBe(200);
    const saved = (await res.json()).data as BoardDetail;
    expect(saved.rows).toEqual(players3);
    expect(saved.version).toBe(1);
    expect(saved.updatedByName).toBe("Test gm-a");
    expect(saved.ownerId).toBe(analyst.id); // any editor edits; the owner stays
  });

  it("rejects a stale version with 409 and keeps the newer order", async () => {
    const board = await createBoard();
    expect((await save(gm, board.id, players3, 0)).status).toBe(200);
    const stale = await save(gm2, board.id, players3.slice(0, 2), 0);
    expect(stale.status).toBe(409);
    expect((await stale.json()).error.code).toBe("CONFLICT");
    const current = (await (await get(gm, board.id)).json()).data as BoardDetail;
    expect(current.rows).toEqual(players3);
  });

  it("forbids scouts and coaches from saving", async () => {
    const board = await createBoard();
    expect((await save(scout, board.id, players3)).status).toBe(403);
    expect((await save(coach, board.id, players3)).status).toBe(403);
    expect(await currentVersion(board.id)).toBe(0);
  });

  it("rejects players from the other sport", async () => {
    const board = await createBoard();
    const res = await save(gm, board.id, [{ kind: "player", playerId: nba[0]! }]);
    expect(res.status).toBe(400);
    expect((await res.json()).error.details.fieldErrors.rows[0]).toMatch(/Only NFL players/);
  });

  it("rejects unknown players, duplicates and blank tier names", async () => {
    const board = await createBoard();
    const ghost = await save(gm, board.id, [
      { kind: "player", playerId: "64b7f0c2a1b2c3d4e5f60718" },
    ]);
    expect(ghost.status).toBe(400);
    const dupe = await save(gm, board.id, [
      { kind: "player", playerId: nfl[0]! },
      { kind: "player", playerId: nfl[0]! },
    ]);
    expect(dupe.status).toBe(400);
    expect((await dupe.json()).error.message).toMatch(/only be on a board once/);
    const blank = await save(gm, board.id, [{ kind: "tier", id: "t1", label: "  " }]);
    expect(blank.status).toBe(400);
  });

  it("renames with PATCH, which also bumps the version", async () => {
    const board = await createBoard();
    const res = await patchRoute(
      makeRequest(`/api/boards/${board.id}`, {
        method: "PATCH",
        cookie: analyst.cookie,
        body: { version: 0, name: "Renamed" },
      }),
      idCtx(board.id),
    );
    expect(res.status).toBe(200);
    expect((await res.json()).data).toMatchObject({ name: "Renamed", version: 1 });
    expect((await save(gm, board.id, players3, 0)).status).toBe(409);
  });
});

describe("deleting boards", () => {
  const del = (actor: Actor, id: string) =>
    deleteRoute(
      makeRequest(`/api/boards/${id}`, { method: "DELETE", cookie: actor.cookie }),
      idCtx(id),
    );

  it("lets the owner delete their board", async () => {
    const board = await createBoard(gm);
    expect((await del(gm, board.id)).status).toBe(200);
    expect(await Board.countDocuments()).toBe(0);
  });

  it("doesn't let other editors delete it", async () => {
    const board = await createBoard(gm);
    expect((await del(gm2, board.id)).status).toBe(403);
    expect((await del(analyst, board.id)).status).toBe(403);
    expect((await del(scout, board.id)).status).toBe(403);
    expect(await Board.countDocuments()).toBe(1);
  });

  it("lets an admin delete any board", async () => {
    const board = await createBoard(gm);
    expect((await del(admin, board.id)).status).toBe(200);
  });
});
