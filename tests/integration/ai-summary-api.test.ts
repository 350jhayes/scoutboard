/**
 * Integration tests for AI scouting summaries: caching, which reports are used, the
 * spending guards and error mapping. Real routes, a real in-memory MongoDB and real
 * session cookies. Only the Claude API client is replaced, so nothing costs money.
 */
import Anthropic from "@anthropic-ai/sdk";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as getRoute, POST as postRoute } from "@/app/api/players/[id]/summary/route";
import { AI_CONFIG, AI_LIMITS } from "@/lib/ai/config";
import type { SummaryResult } from "@/lib/ai/client";
import type { PlayerAiSummary, SummaryState } from "@/lib/ai/service";
import type { RouteContext } from "@/lib/api/handler";
import { ROLES, type Role } from "@/lib/auth/roles";
import { REPORT_STATUSES, type ReportStatus } from "@/lib/reports/status";
import { generatePlayers, seedPlayers } from "@/lib/seed/players";
import { PlayerSummary } from "@/models/PlayerSummary";
import { RateLimit } from "@/models/RateLimit";
import { Report } from "@/models/Report";
import { User } from "@/models/User";
import { clearTestDb, startTestDb, stopTestDb } from "../helpers/db";
import { makeRequest, sessionCookie } from "../helpers/session";

const ai = vi.hoisted(() => ({
  enabled: true,
  requestSummary: vi.fn<(prompt: string) => Promise<SummaryResult>>(),
}));
vi.mock("@/lib/ai/client", () => ({
  aiEnabled: () => ai.enabled,
  requestSummary: ai.requestSummary,
}));

const wr = generatePlayers().find((p) => p.sport === "nfl" && p.position === "WR")!;
const playerId = String(wr._id);
const ctx = (id = playerId): RouteContext => ({ params: Promise.resolve({ id }) });

const MODEL_OUTPUT: SummaryResult = {
  ok: true,
  model: AI_CONFIG.model,
  output: {
    verdict: " Polished route runner with a starter's floor. ",
    strengths: ["Separation", "Hands", "  "],
    concerns: ["Blocking effort"],
    disagreements: [],
    confidence: "medium",
  },
};

type Actor = { id: string; cookie: string };
let scout: Actor, coach: Actor;

async function makeActor(label: string, role: Role): Promise<Actor> {
  const user = await User.create({
    email: `${label}@test.dev`,
    name: `Test ${label}`,
    role,
    passwordHash: "x",
  });
  const id = String(user._id);
  return { id, cookie: await sessionCookie({ id, role }) };
}

async function makeReport(status: ReportStatus, summary: string) {
  return Report.create({
    player: wr._id,
    playerName: `${wr.firstName} ${wr.lastName}`,
    sport: "nfl",
    position: "WR",
    author: scout.id,
    status,
    skills: [
      { key: "routes", grade: 8 },
      { key: "hands", grade: 7 },
      { key: "separation", grade: 8 },
      { key: "yac", grade: 6 },
      { key: "blocking", grade: 5 },
    ],
    strengths: ["Separation"],
    weaknesses: ["Blocking"],
    summary,
    review:
      status === REPORT_STATUSES.APPROVED
        ? { reviewer: coach.id, decision: status, decidedAt: new Date() }
        : null,
  });
}

async function getState(actor: Actor = coach) {
  const res = await getRoute(makeRequest(`/api/players/${playerId}/summary`, actor), ctx());
  expect(res.status).toBe(200);
  return (await res.json()).data as SummaryState;
}

function generate(actor: Actor = coach, id = playerId) {
  return postRoute(
    makeRequest(`/api/players/${id}/summary`, { method: "POST", cookie: actor.cookie }),
    ctx(id),
  );
}

beforeAll(startTestDb);
afterAll(stopTestDb);

beforeEach(async () => {
  vi.clearAllMocks();
  ai.enabled = true;
  ai.requestSummary.mockResolvedValue(MODEL_OUTPUT);
  await clearTestDb();
  await seedPlayers();
  await PlayerSummary.syncIndexes();
  scout = await makeActor("scout-a", ROLES.SCOUT);
  coach = await makeActor("coach-a", ROLES.COACH);
});

describe("AI summary state", () => {
  it("reports the feature as off when no API key is configured", async () => {
    ai.enabled = false;
    expect(await getState()).toEqual({ enabled: false, approvedCount: 0, summary: null });
  });

  it("counts only approved reports", async () => {
    await makeReport(REPORT_STATUSES.APPROVED, "Approved one");
    await makeReport(REPORT_STATUSES.PENDING, "Pending one");
    expect(await getState()).toMatchObject({ enabled: true, approvedCount: 1, summary: null });
  });

  it("requires sign-in", async () => {
    const res = await getRoute(makeRequest(`/api/players/${playerId}/summary`), ctx());
    expect(res.status).toBe(401);
  });
});

describe("generating a summary", () => {
  it("summarizes only approved reports and stores a normalized result", async () => {
    await makeReport(REPORT_STATUSES.APPROVED, "Approved: smooth in and out of breaks");
    await makeReport(REPORT_STATUSES.PENDING, "SECRET pending opinion");

    const res = await generate(coach);
    expect(res.status).toBe(201);
    const summary = (await res.json()).data as PlayerAiSummary;
    expect(summary).toMatchObject({
      verdict: "Polished route runner with a starter's floor.",
      strengths: ["Separation", "Hands"],
      reportCount: 1,
      model: AI_CONFIG.model,
    });

    const prompt = ai.requestSummary.mock.calls[0]![0];
    expect(prompt).toContain("smooth in and out of breaks");
    expect(prompt).not.toContain("SECRET pending opinion");
    expect(await PlayerSummary.countDocuments()).toBe(1);
  });

  it("serves the cached summary without calling the model again", async () => {
    await makeReport(REPORT_STATUSES.APPROVED, "Approved");
    await generate(coach);
    const again = await generate(scout);
    expect(again.status).toBe(201);
    expect(ai.requestSummary).toHaveBeenCalledTimes(1);
    expect((await getState(scout)).summary?.verdict).toContain("Polished route runner");
  });

  it("treats the summary as stale once an approved report changes", async () => {
    const report = await makeReport(REPORT_STATUSES.APPROVED, "Approved");
    await generate(coach);

    report.summary = "Revised after the pro day";
    await report.save(); // bumps the version
    expect((await getState()).summary).toBeNull();

    await generate(coach);
    expect(ai.requestSummary).toHaveBeenCalledTimes(2);
    expect(ai.requestSummary.mock.calls[1]![0]).toContain("Revised after the pro day");
  });

  it("refuses when there's nothing to summarize, or the player doesn't exist", async () => {
    expect((await generate(coach)).status).toBe(400);
    expect((await generate(coach, "64b7f0c2a1b2c3d4e5f60718")).status).toBe(404);
    expect(ai.requestSummary).not.toHaveBeenCalled();
  });

  it("is unavailable when no API key is configured", async () => {
    ai.enabled = false;
    await makeReport(REPORT_STATUSES.APPROVED, "Approved");
    const res = await generate(coach);
    expect(res.status).toBe(503);
    expect((await res.json()).error.code).toBe("SERVICE_UNAVAILABLE");
  });
});

describe("spending guards", () => {
  it("pauses new generations once the site's daily cap is reached", async () => {
    await makeReport(REPORT_STATUSES.APPROVED, "Approved");
    const day = 24 * 60 * 60_000;
    const windowStart = Math.floor(Date.now() / day) * day;
    await RateLimit.create({
      key: `ai-daily:site:${windowStart}`,
      count: AI_LIMITS.sitePerDay,
      expiresAt: new Date(windowStart + day),
    });

    const res = await generate(coach);
    expect(res.status).toBe(429);
    expect((await res.json()).error.message).toMatch(/paused for today/);
    expect(ai.requestSummary).not.toHaveBeenCalled();
  });

  it("rate-limits each user's generate requests", async () => {
    await makeReport(REPORT_STATUSES.APPROVED, "Approved");
    for (let i = 0; i < AI_LIMITS.perUserPerHour; i++) {
      expect((await generate(coach)).status).toBe(201);
    }
    expect((await generate(coach)).status).toBe(429);
    expect((await generate(scout)).status).toBe(201); // per user, not global
  });
});

describe("model failures", () => {
  beforeEach(async () => {
    await makeReport(REPORT_STATUSES.APPROVED, "Approved");
  });

  it("maps a refusal to 503 and caches nothing", async () => {
    ai.requestSummary.mockResolvedValue({ ok: false, reason: "refused" });
    const res = await generate(coach);
    expect(res.status).toBe(503);
    expect((await res.json()).error.message).toMatch(/declined/);
    expect(await PlayerSummary.countDocuments()).toBe(0);
  });

  it("maps a busy or rate-limited API to 503", async () => {
    ai.requestSummary.mockRejectedValue(
      new Anthropic.RateLimitError(429, undefined, "rate limited", new Headers()),
    );
    expect((await generate(coach)).status).toBe(503);
  });

  it("treats a bad API key as a real error (500), not a temporary one", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    ai.requestSummary.mockRejectedValue(
      new Anthropic.AuthenticationError(401, undefined, "invalid x-api-key", new Headers()),
    );
    expect((await generate(coach)).status).toBe(500);
    spy.mockRestore();
  });
});
