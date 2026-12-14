/**
 * Integration tests for the watchlists API: default lists, private vs shared visibility,
 * owner-only changes and idempotent adds. Real routes, a real in-memory MongoDB and real
 * Auth.js session cookies.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { DELETE as removeRoute } from "@/app/api/watchlists/[id]/players/[playerId]/route";
import { POST as addRoute } from "@/app/api/watchlists/[id]/players/route";
import {
  DELETE as deleteRoute,
  GET as getRoute,
  PATCH as patchRoute,
} from "@/app/api/watchlists/[id]/route";
import { GET as listRoute, POST as createRoute } from "@/app/api/watchlists/route";
import type { RouteContext } from "@/lib/api/handler";
import { ROLES, type Role } from "@/lib/auth/roles";
import { DEFAULT_WATCHLIST_NAME } from "@/lib/boards/config";
import type { WatchlistDetail, WatchlistSummary } from "@/lib/boards/queries";
import { ensureDefaultWatchlist } from "@/lib/boards/service";
import { generatePlayers, seedPlayers } from "@/lib/seed/players";
import { Watchlist } from "@/models/Watchlist";
import { User } from "@/models/User";
import { clearTestDb, startTestDb, stopTestDb } from "../helpers/db";
import { makeRequest, sessionCookie } from "../helpers/session";

const players = generatePlayers().map((p) => String(p._id));

type Actor = { id: string; cookie: string; role: Role };
let scout: Actor, coach: Actor, gm: Actor, admin: Actor;

const noParams: RouteContext = { params: Promise.resolve({}) };
const idCtx = (id: string, playerId?: string): RouteContext => ({
  params: Promise.resolve(playerId ? { id, playerId } : { id }),
});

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
  await Watchlist.syncIndexes();
  scout = await makeActor("scout-a", ROLES.SCOUT);
  coach = await makeActor("coach-a", ROLES.COACH);
  gm = await makeActor("gm-a", ROLES.GM);
  admin = await makeActor("admin-a", ROLES.ADMIN);
});

// ---- Request helpers -----------------------------------------------------------------

async function list(actor: Actor) {
  const res = await listRoute(makeRequest("/api/watchlists", { cookie: actor.cookie }), noParams);
  expect(res.status).toBe(200);
  return (await res.json()).data as { mine: WatchlistSummary[]; shared: WatchlistSummary[] };
}

async function createList(actor: Actor, body: Record<string, unknown>) {
  const res = await createRoute(
    makeRequest("/api/watchlists", { method: "POST", cookie: actor.cookie, body }),
    noParams,
  );
  expect(res.status).toBe(201);
  return (await res.json()).data as WatchlistDetail;
}

const get = (actor: Actor, id: string) =>
  getRoute(makeRequest(`/api/watchlists/${id}`, { cookie: actor.cookie }), idCtx(id));

const add = (actor: Actor, id: string, playerId: string) =>
  addRoute(
    makeRequest(`/api/watchlists/${id}/players`, {
      method: "POST",
      cookie: actor.cookie,
      body: { playerId },
    }),
    idCtx(id),
  );

const remove = (actor: Actor, id: string, playerId: string) =>
  removeRoute(
    makeRequest(`/api/watchlists/${id}/players/${playerId}`, {
      method: "DELETE",
      cookie: actor.cookie,
    }),
    idCtx(id, playerId),
  );

// ---- Tests ---------------------------------------------------------------------------

describe("default watchlist", () => {
  it("is created on first use, once, for every role", async () => {
    for (const actor of [scout, coach, gm, admin]) {
      const first = await list(actor);
      const again = await list(actor);
      expect(first.mine).toHaveLength(1);
      expect(first.mine[0]).toMatchObject({ name: DEFAULT_WATCHLIST_NAME, isDefault: true });
      expect(again.mine.map((l) => l.id)).toEqual(first.mine.map((l) => l.id));
    }
  });

  it("survives concurrent first requests (one list, no error)", async () => {
    const ids = await Promise.all(Array.from({ length: 5 }, () => ensureDefaultWatchlist(scout)));
    expect(new Set(ids).size).toBe(1);
    expect(await Watchlist.countDocuments({ owner: scout.id })).toBe(1);
  });

  it("can't be deleted", async () => {
    const { mine } = await list(scout);
    const res = await deleteRoute(
      makeRequest(`/api/watchlists/${mine[0]!.id}`, { method: "DELETE", cookie: scout.cookie }),
      idCtx(mine[0]!.id),
    );
    expect(res.status).toBe(409);
  });
});

describe("adding and removing players", () => {
  it("adds idempotently and removes", async () => {
    const { mine } = await list(coach);
    const id = mine[0]!.id;
    expect((await add(coach, id, players[0]!)).status).toBe(200);
    expect((await add(coach, id, players[0]!)).status).toBe(200);
    expect((await add(coach, id, players[1]!)).status).toBe(200);
    let detail = (await (await get(coach, id)).json()).data as WatchlistDetail;
    expect(detail.players.map((p) => p.id)).toEqual([players[0], players[1]]);

    expect((await remove(coach, id, players[0]!)).status).toBe(200);
    detail = (await (await get(coach, id)).json()).data as WatchlistDetail;
    expect(detail.players.map((p) => p.id)).toEqual([players[1]]);
  });

  it("rejects unknown players", async () => {
    const { mine } = await list(scout);
    const res = await add(scout, mine[0]!.id, "64b7f0c2a1b2c3d4e5f60718");
    expect(res.status).toBe(400);
    expect((await res.json()).error.details.fieldErrors.playerId).toBeDefined();
  });
});

describe("private and shared lists", () => {
  it("hides private lists from everyone else, admins included (404)", async () => {
    const mine = await createList(scout, { name: "Sleepers" });
    for (const other of [gm, admin, coach]) {
      expect((await get(other, mine.id)).status).toBe(404);
      expect((await add(other, mine.id, players[0]!)).status).toBe(404);
      expect((await list(other)).shared).toEqual([]);
    }
  });

  it("shows shared lists to all staff, read-only (403 on changes)", async () => {
    const shared = await createList(scout, { name: "QB room", shared: true });
    expect((await add(scout, shared.id, players[0]!)).status).toBe(200);

    expect((await list(coach)).shared.map((l) => l.name)).toEqual(["QB room"]);
    const seen = (await (await get(coach, shared.id)).json()).data as WatchlistDetail;
    expect(seen.players).toHaveLength(1);
    expect(seen.ownerName).toBe("Test scout-a");

    expect((await add(coach, shared.id, players[1]!)).status).toBe(403);
    expect((await remove(gm, shared.id, players[0]!)).status).toBe(403);
    const rename = await patchRoute(
      makeRequest(`/api/watchlists/${shared.id}`, {
        method: "PATCH",
        cookie: admin.cookie,
        body: { name: "Mine now" },
      }),
      idCtx(shared.id),
    );
    expect(rename.status).toBe(403);
  });

  it("lets the owner unshare a list, hiding it again", async () => {
    const shared = await createList(gm, { name: "Board risers", shared: true });
    expect((await list(scout)).shared).toHaveLength(1);
    const res = await patchRoute(
      makeRequest(`/api/watchlists/${shared.id}`, {
        method: "PATCH",
        cookie: gm.cookie,
        body: { shared: false },
      }),
      idCtx(shared.id),
    );
    expect(res.status).toBe(200);
    expect((await list(scout)).shared).toEqual([]);
    expect((await get(scout, shared.id)).status).toBe(404);
  });

  it("lets the owner delete a list they created", async () => {
    const extra = await createList(coach, { name: "Temp" });
    const res = await deleteRoute(
      makeRequest(`/api/watchlists/${extra.id}`, { method: "DELETE", cookie: coach.cookie }),
      idCtx(extra.id),
    );
    expect(res.status).toBe(200);
    expect((await get(coach, extra.id)).status).toBe(404);
  });
});
