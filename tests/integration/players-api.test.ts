/**
 * Integration tests for the players API routes: auth, permissions, validation, shapes.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GET as getPlayerRoute } from "@/app/api/players/[id]/route";
import { GET as listRoute } from "@/app/api/players/route";
import { GET as searchRoute } from "@/app/api/players/search/route";
import type { RouteContext } from "@/lib/api/handler";
import { ROLES } from "@/lib/auth/roles";
import { generatePlayers, seedPlayers } from "@/lib/seed/players";
import { SPORTS } from "@/lib/sport";
import { User } from "@/models/User";
import { startTestDb, stopTestDb } from "../helpers/db";
import { makeRequest, sessionCookie } from "../helpers/session";

const noParams: RouteContext = { params: Promise.resolve({}) };
const players = generatePlayers();
let cookie = "";

beforeAll(async () => {
  await startTestDb();
  await seedPlayers();
  // Coaches have the narrowest access; they can still read players.
  const coach = await User.create({
    email: "coach@test.dev",
    name: "Coach",
    role: ROLES.COACH,
    passwordHash: "x",
  });
  cookie = await sessionCookie({ id: String(coach._id), role: ROLES.COACH });
});
afterAll(stopTestDb);

describe("GET /api/players", () => {
  it("requires a session", async () => {
    const res = await listRoute(makeRequest("/api/players"), noParams);
    expect(res.status).toBe(401);
  });

  it("returns a page of players in the { data } shape", async () => {
    const res = await listRoute(
      makeRequest("/api/players?sport=nba&pos=C&limit=5", { cookie }),
      noParams,
    );
    expect(res.status).toBe(200);
    const { data } = await res.json();
    expect(data.items).toHaveLength(5);
    expect(data.total).toBe(
      players.filter((p) => p.sport === SPORTS.NBA && p.position === "C").length,
    );
    expect(data.items[0]).toEqual(
      expect.objectContaining({
        id: expect.any(String),
        sport: "nba",
        position: "C",
        grade: expect.any(Number),
      }),
    );
    expect(data.items[0]).not.toHaveProperty("searchTokens");
  });

  it("rejects invalid filters with 400 and field errors", async () => {
    const res = await listRoute(
      makeRequest("/api/players?sport=nba&pos=QB&limit=500", { cookie }),
      noParams,
    );
    expect(res.status).toBe(400);
    const { error } = await res.json();
    expect(error.code).toBe("VALIDATION_ERROR");
    expect(Object.keys(error.details.fieldErrors).sort()).toEqual(["limit", "pos"]);
  });
});

describe("GET /api/players/:id", () => {
  const ctx = (id: string): RouteContext => ({ params: Promise.resolve({ id }) });

  it("returns the player profile", async () => {
    const p = players[0]!;
    const res = await getPlayerRoute(
      makeRequest(`/api/players/${p._id}`, { cookie }),
      ctx(String(p._id)),
    );
    expect(res.status).toBe(200);
    expect((await res.json()).data).toMatchObject({ id: String(p._id), lastName: p.lastName });
  });

  it("returns 404 for an unknown player", async () => {
    const res = await getPlayerRoute(
      makeRequest("/api/players/x", { cookie }),
      ctx("6650f0c1a2b3c4d5e6f70812"),
    );
    expect(res.status).toBe(404);
    expect((await res.json()).error.code).toBe("NOT_FOUND");
  });

  it("returns 400 for a malformed id", async () => {
    const res = await getPlayerRoute(makeRequest("/api/players/x", { cookie }), ctx("not-an-id"));
    expect(res.status).toBe(400);
  });
});

describe("GET /api/players/search", () => {
  it("finds players by name across sports", async () => {
    const p = players.find((x) => x.sport === SPORTS.NBA)!;
    const res = await searchRoute(
      makeRequest(`/api/players/search?q=${encodeURIComponent(`${p.firstName} ${p.lastName}`)}`, {
        cookie,
      }),
      noParams,
    );
    const { data } = await res.json();
    expect(data[0]).toMatchObject({ id: String(p._id), schoolAbbr: p.school.abbr });
  });

  it("requires a query", async () => {
    const res = await searchRoute(makeRequest("/api/players/search", { cookie }), noParams);
    expect(res.status).toBe(400);
  });
});
