/**
 * Integration tests for the reports API: the workflow, role enforcement, visibility,
 * optimistic concurrency, audit logging and transactional writes. Real routes, a real
 * in-memory MongoDB replica set and real Auth.js session cookies.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as approveRoute } from "@/app/api/reports/[id]/approve/route";
import { GET as historyRoute } from "@/app/api/reports/[id]/history/route";
import { POST as rejectRoute } from "@/app/api/reports/[id]/reject/route";
import { POST as reviseRoute } from "@/app/api/reports/[id]/revise/route";
import { GET as getRoute, PATCH as patchRoute } from "@/app/api/reports/[id]/route";
import { POST as submitRoute } from "@/app/api/reports/[id]/submit/route";
import { GET as listRoute, POST as createRoute } from "@/app/api/reports/route";
import { GET as searchRoute } from "@/app/api/reports/search/route";
import type { RouteContext } from "@/lib/api/handler";
import { AUDIT_ACTIONS } from "@/lib/audit/actions";
import { ROLES, type Role } from "@/lib/auth/roles";
import { skillsFor } from "@/lib/reports/config";
import { generatePlayers, seedPlayers } from "@/lib/seed/players";
import { SPORTS } from "@/lib/sport";
import { AuditLog } from "@/models/AuditLog";
import { Player } from "@/models/Player";
import { RateLimit } from "@/models/RateLimit";
import { Report } from "@/models/Report";
import { ReportRevision } from "@/models/ReportRevision";
import { User } from "@/models/User";
import { clearTestDb, startTestDb, stopTestDb } from "../helpers/db";
import { makeRequest, sessionCookie } from "../helpers/session";

const players = generatePlayers();
const qb = players.find((p) => p.sport === SPORTS.NFL && p.position === "QB")!;
const otherQb = players.filter((p) => p.sport === SPORTS.NFL && p.position === "QB")[1]!;
const nbaGuard = players.find((p) => p.sport === SPORTS.NBA && p.position === "PG")!;
const QB_SKILLS = skillsFor(SPORTS.NFL, "QB");

type Actor = { id: string; cookie: string; role: Role };
// One user per role, plus a second scout. Reassigned before each test.
let scout: Actor, scout2: Actor, analyst: Actor, coach: Actor, gm: Actor, admin: Actor;

const noParams: RouteContext = { params: Promise.resolve({}) };
const idCtx = (id: string): RouteContext => ({ params: Promise.resolve({ id }) });

async function makeActor(label: string, role: Role): Promise<Actor> {
  const user = await User.create({
    email: `${label}@test.dev`,
    name: `Test ${label}`,
    role,
    passwordHash: "x",
  });
  return {
    id: String(user._id),
    role,
    cookie: await sessionCookie({ id: String(user._id), role }),
  };
}

beforeAll(async () => {
  await startTestDb();
});
afterAll(stopTestDb);

beforeEach(async () => {
  await clearTestDb();
  await seedPlayers();
  scout = await makeActor("scout-a", ROLES.SCOUT);
  scout2 = await makeActor("scout-b", ROLES.SCOUT);
  analyst = await makeActor("analyst-a", ROLES.ANALYST);
  coach = await makeActor("coach-a", ROLES.COACH);
  gm = await makeActor("gm-a", ROLES.GM);
  admin = await makeActor("admin-a", ROLES.ADMIN);
});

// ---- Request helpers -----------------------------------------------------------------

const completeContent = {
  skills: QB_SKILLS.map((s, i) => ({ key: s.key, grade: 6 + (i % 3) })),
  strengths: ["Quick release", "Throws with anticipation"],
  weaknesses: ["Footwork breaks down under pressure"],
  summary:
    "Rhythm passer who wins with timing and placement. Starter traits if the footwork cleans up.",
  comparisonPlayerId: null,
  comparisonNote: "",
};

async function create(actor: Actor, body: Record<string, unknown> = {}) {
  return createRoute(
    makeRequest("/api/reports", {
      method: "POST",
      cookie: actor.cookie,
      body: { playerId: String(qb._id), ...completeContent, ...body },
    }),
    noParams,
  );
}

async function createDraft(actor: Actor = scout, body: Record<string, unknown> = {}) {
  const res = await create(actor, body);
  expect(res.status).toBe(201);
  return (await res.json()).data as { id: string; version: number; status: string };
}

const transitions = {
  submit: submitRoute,
  approve: approveRoute,
  reject: rejectRoute,
  revise: reviseRoute,
};

async function transition(
  action: keyof typeof transitions,
  actor: Actor,
  id: string,
  body: Record<string, unknown> = {},
) {
  const version = body.version ?? (await currentVersion(id));
  return transitions[action](
    makeRequest(`/api/reports/${id}/${action}`, {
      method: "POST",
      cookie: actor.cookie,
      body: { version, ...body },
    }),
    idCtx(id),
  );
}

async function currentVersion(id: string): Promise<number> {
  const doc = await Report.findById(id).select("version").lean();
  return (doc as { version?: number } | null)?.version ?? 0;
}

async function pendingReport(author: Actor = scout) {
  const { id } = await createDraft(author);
  expect((await transition("submit", author, id)).status).toBe(200);
  return id;
}

const statusOf = async (id: string) => (await Report.findById(id).lean())?.status;
const errorCode = async (res: Response) => (await res.json()).error.code as string;

// ---- Tests ---------------------------------------------------------------------------

describe("POST /api/reports", () => {
  it("requires a session", async () => {
    const res = await createRoute(
      makeRequest("/api/reports", { method: "POST", body: {} }),
      noParams,
    );
    expect(res.status).toBe(401);
  });

  it("forbids coaches from writing reports", async () => {
    const res = await create(coach);
    expect(res.status).toBe(403);
    expect(await Report.countDocuments()).toBe(0);
  });

  it("creates a draft with a calculated overall grade and a first revision", async () => {
    const res = await create(scout);
    expect(res.status).toBe(201);
    const { data } = await res.json();
    expect(data).toEqual(
      expect.objectContaining({
        status: "draft",
        version: 0,
        playerName: `${qb.firstName} ${qb.lastName}`,
        authorId: scout.id,
        overall: expect.any(Number),
      }),
    );
    expect(data.overall).toBeGreaterThanOrEqual(6);
    expect(data.overall).toBeLessThanOrEqual(8);
    const revisions = await ReportRevision.find({ report: data.id }).lean();
    expect(revisions.map((r) => r.action)).toEqual(["create"]);
  });

  it("rejects skills that don't belong to the player's position", async () => {
    const res = await create(scout, { skills: [{ key: "rebounding", grade: 7 }] });
    expect(res.status).toBe(400);
    const { error } = await res.json();
    expect(error.details.fieldErrors.skills[0]).toMatch(/rebounding/);
  });

  it("rejects grades outside 1–10 or with decimals", async () => {
    expect((await create(scout, { skills: [{ key: "arm", grade: 11 }] })).status).toBe(400);
    expect((await create(scout, { skills: [{ key: "arm", grade: 7.5 }] })).status).toBe(400);
  });

  it("only compares players from the same sport, and not the player himself", async () => {
    const otherSport = await create(scout, { comparisonPlayerId: String(nbaGuard._id) });
    expect(otherSport.status).toBe(400);
    const self = await create(scout, { comparisonPlayerId: String(qb._id) });
    expect(self.status).toBe(400);
    const ok = await create(scout, {
      comparisonPlayerId: String(otherQb._id),
      comparisonNote: "Similar release and frame",
    });
    expect(ok.status).toBe(201);
    expect((await ok.json()).data.comparisonPlayer.id).toBe(String(otherQb._id));
  });

  it("404s for an unknown player", async () => {
    const res = await create(scout, { playerId: "a".repeat(24) });
    expect(res.status).toBe(404);
  });
});

describe("visibility", () => {
  it("keeps drafts private to their author", async () => {
    const { id } = await createDraft(scout);
    for (const actor of [scout2, gm, admin, coach]) {
      const res = await getRoute(
        makeRequest(`/api/reports/${id}`, { cookie: actor.cookie }),
        idCtx(id),
      );
      expect(res.status, actor.role).toBe(404);
    }
    const own = await getRoute(
      makeRequest(`/api/reports/${id}`, { cookie: scout.cookie }),
      idCtx(id),
    );
    expect(own.status).toBe(200);
  });

  it("shows coaches approved reports only", async () => {
    const pendingId = await pendingReport();
    const approvedId = await pendingReport(analyst);
    expect((await transition("approve", gm, approvedId)).status).toBe(200);

    const res = await listRoute(
      makeRequest("/api/reports?sport=nfl", { cookie: coach.cookie }),
      noParams,
    );
    const { data } = await res.json();
    expect(data.items.map((r: { id: string }) => r.id)).toEqual([approvedId]);

    const hidden = await getRoute(
      makeRequest(`/api/reports/${pendingId}`, { cookie: coach.cookie }),
      idCtx(pendingId),
    );
    expect(hidden.status).toBe(404);
  });

  it("lists the review queue without the reviewer's own reports", async () => {
    const scoutReport = await pendingReport(scout);
    await pendingReport(gm);
    const res = await listRoute(
      makeRequest("/api/reports?sport=nfl&view=queue", { cookie: gm.cookie }),
      noParams,
    );
    const { data } = await res.json();
    expect(data.items.map((r: { id: string }) => r.id)).toEqual([scoutReport]);
  });
});

describe("GET /api/reports/search", () => {
  it("finds reports by player name, only those the caller can see", async () => {
    const draft = await createDraft(scout);
    const pending = await pendingReport(analyst);
    const q = encodeURIComponent(qb.lastName);

    const asScout = await searchRoute(
      makeRequest(`/api/reports/search?q=${q}`, { cookie: scout.cookie }),
      noParams,
    );
    expect((await asScout.json()).data.map((r: { id: string }) => r.id).sort()).toEqual(
      [draft.id, pending].sort(),
    );

    const asCoach = await searchRoute(
      makeRequest(`/api/reports/search?q=${q}`, { cookie: coach.cookie }),
      noParams,
    );
    expect((await asCoach.json()).data).toEqual([]);
  });
});

describe("PATCH /api/reports/:id", () => {
  async function patch(actor: Actor, id: string, body: Record<string, unknown>) {
    return patchRoute(
      makeRequest(`/api/reports/${id}`, {
        method: "PATCH",
        cookie: actor.cookie,
        body: { ...completeContent, ...body },
      }),
      idCtx(id),
    );
  }

  it("lets the author edit a draft and bumps the version", async () => {
    const { id } = await createDraft();
    const res = await patch(scout, id, {
      version: 0,
      summary: `${completeContent.summary} Updated.`,
    });
    expect(res.status).toBe(200);
    expect((await res.json()).data.version).toBe(1);
    const revisions = await ReportRevision.find({ report: id }).sort({ version: 1 }).lean();
    expect(revisions.map((r) => [r.action, r.version])).toEqual([
      ["create", 0],
      ["edit", 1],
    ]);
  });

  it("treats saving unchanged content as a no-op", async () => {
    const { id } = await createDraft();
    const res = await patch(scout, id, { version: 0 });
    expect(res.status).toBe(200);
    expect((await res.json()).data.version).toBe(0);
    expect(await ReportRevision.countDocuments({ report: id })).toBe(1);
  });

  it("refuses a stale version with 409 instead of overwriting", async () => {
    const { id } = await createDraft();
    expect(
      (await patch(scout, id, { version: 0, summary: `${completeContent.summary} v2` })).status,
    ).toBe(200);
    const stale = await patch(scout, id, {
      version: 0,
      summary: "Overwrite attempt from an old tab",
    });
    expect(stale.status).toBe(409);
    expect(await errorCode(stale)).toBe("CONFLICT");
  });

  it("hides another scout's draft (404) and can't edit once submitted (409)", async () => {
    const { id } = await createDraft();
    expect((await patch(scout2, id, { version: 0 })).status).toBe(404);
    expect((await transition("submit", scout, id)).status).toBe(200);
    const res = await patch(scout, id, { version: 1 });
    expect(res.status).toBe(409);
  });

  it("forbids another scout editing a submitted report they can see", async () => {
    const id = await pendingReport();
    const res = await patch(scout2, id, { version: 1 });
    expect(res.status).toBe(403);
  });
});

describe("workflow: submit", () => {
  it("refuses an incomplete draft and lists what's missing", async () => {
    const { id } = await createDraft(scout, { strengths: [], skills: [] });
    const res = await transition("submit", scout, id);
    expect(res.status).toBe(400);
    const { error } = await res.json();
    expect(error.details.formErrors).toEqual(["Grade every skill", "Add at least one strength"]);
    expect(await statusOf(id)).toBe("draft");
  });

  it("moves a complete draft to pending and audits it", async () => {
    const id = await pendingReport();
    expect(await statusOf(id)).toBe("pending");
    const audit = await AuditLog.find({ target: id }).lean();
    expect(audit.map((a) => a.action)).toEqual([AUDIT_ACTIONS.REPORT_SUBMIT]);
  });

  it("only lets the author submit", async () => {
    const { id } = await createDraft();
    // Not visible to others while a draft, so it's a 404 rather than a 403.
    expect((await transition("submit", gm, id)).status).toBe(404);
  });
});

describe("workflow: approve", () => {
  it("forbids a scout from approving a report", async () => {
    const id = await pendingReport(scout2);
    const res = await transition("approve", scout, id);
    expect(res.status).toBe(403);
    expect(await errorCode(res)).toBe("FORBIDDEN");
    expect(await statusOf(id)).toBe("pending");
    expect(await AuditLog.countDocuments({ action: AUDIT_ACTIONS.REPORT_APPROVE })).toBe(0);
  });

  it("forbids analysts and coaches too", async () => {
    const id = await pendingReport();
    expect((await transition("approve", analyst, id)).status).toBe(403);
    expect((await transition("approve", coach, id)).status).toBe(403);
    expect(await statusOf(id)).toBe("pending");
  });

  it("stops a GM approving their own report", async () => {
    const id = await pendingReport(gm);
    const res = await transition("approve", gm, id);
    expect(res.status).toBe(403);
    expect((await res.json()).error.message).toMatch(/own report/);
  });

  it("lets a GM approve: records the review, audits it and updates the consensus grade", async () => {
    const id = await pendingReport();
    const before = (await Player.findById(qb._id).lean())!.grade;
    const res = await transition("approve", gm, id, { comment: "Good work." });
    expect(res.status).toBe(200);
    const { data } = await res.json();
    expect(data.status).toBe("approved");
    expect(data.review).toEqual(
      expect.objectContaining({
        reviewerName: "Test gm-a",
        decision: "approved",
        comment: "Good work.",
      }),
    );

    const [audit] = await AuditLog.find({ action: AUDIT_ACTIONS.REPORT_APPROVE }).lean();
    expect(audit).toEqual(
      expect.objectContaining({
        actorRole: ROLES.GM,
        fromStatus: "pending",
        toStatus: "approved",
        comment: "Good work.",
        consensusBefore: before,
        consensusAfter: data.overall,
      }),
    );
    expect(String(audit!.actor)).toBe(gm.id);
    expect((await Player.findById(qb._id).lean())!.grade).toBe(data.overall);
  });

  it("averages every approved report into the consensus", async () => {
    const a = await pendingReport(scout);
    const b = await pendingReport(analyst);
    await transition("approve", gm, a);
    await transition("approve", admin, b);
    const overalls = (await Report.find({ _id: { $in: [a, b] } }).lean()).map((r) => r.overall!);
    const mean = Math.round(((overalls[0]! + overalls[1]!) / 2) * 10) / 10;
    expect((await Player.findById(qb._id).lean())!.grade).toBe(mean);
  });

  it("can't approve twice", async () => {
    const id = await pendingReport();
    expect((await transition("approve", gm, id)).status).toBe(200);
    expect((await transition("approve", admin, id)).status).toBe(409);
    expect(await AuditLog.countDocuments({ action: AUDIT_ACTIONS.REPORT_APPROVE })).toBe(1);
  });

  it("is atomic: if the audit write fails, the approval is rolled back", async () => {
    const id = await pendingReport();
    const spy = vi.spyOn(AuditLog, "create").mockRejectedValueOnce(new Error("disk full"));
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await transition("approve", gm, id);
    spy.mockRestore();
    consoleSpy.mockRestore();

    expect(res.status).toBe(500);
    expect(await statusOf(id)).toBe("pending");
    expect(await ReportRevision.countDocuments({ report: id, action: "approve" })).toBe(0);
    expect((await Player.findById(qb._id).lean())!.grade).toBe(qb.grade);
  });
});

describe("workflow: reject and revise", () => {
  it("requires a comment to reject", async () => {
    const id = await pendingReport();
    const res = await transition("reject", gm, id, { comment: "no" });
    expect(res.status).toBe(400);
    expect((await res.json()).error.details.fieldErrors.comment).toBeDefined();
    expect(await statusOf(id)).toBe("pending");
  });

  it("rejects with a comment, audits it, and lets the author revise and resubmit", async () => {
    const id = await pendingReport();
    const comment = "Needs more film on his processing against the blitz.";
    const rejected = await transition("reject", gm, id, { comment });
    expect(rejected.status).toBe(200);
    expect((await rejected.json()).data.review.comment).toBe(comment);

    const audit = await AuditLog.findOne({ action: AUDIT_ACTIONS.REPORT_REJECT }).lean();
    expect(audit).toEqual(
      expect.objectContaining({ comment, toStatus: "rejected", actorRole: ROLES.GM }),
    );
    // Rejections don't change the consensus grade.
    expect((await Player.findById(qb._id).lean())!.grade).toBe(qb.grade);

    expect((await transition("revise", scout2, id)).status).toBe(403);
    expect((await transition("revise", scout, id)).status).toBe(200);
    expect(await statusOf(id)).toBe("draft");
    expect((await transition("submit", scout, id)).status).toBe(200);
    expect(await statusOf(id)).toBe("pending");

    const actions = (await AuditLog.find({ target: id }).sort({ createdAt: 1 }).lean()).map(
      (a) => a.action,
    );
    expect(actions).toEqual([
      AUDIT_ACTIONS.REPORT_SUBMIT,
      AUDIT_ACTIONS.REPORT_REJECT,
      AUDIT_ACTIONS.REPORT_REVISE,
      AUDIT_ACTIONS.REPORT_SUBMIT,
    ]);
  });
});

describe("GET /api/reports/:id/history", () => {
  it("returns every revision in order with what changed", async () => {
    const { id } = await createDraft();
    await patchRoute(
      makeRequest(`/api/reports/${id}`, {
        method: "PATCH",
        cookie: scout.cookie,
        body: {
          ...completeContent,
          version: 0,
          skills: completeContent.skills.map((s) =>
            s.key === "accuracy" ? { ...s, grade: 9 } : s,
          ),
        },
      }),
      idCtx(id),
    );
    await transition("submit", scout, id);
    await transition("approve", gm, id);

    const res = await historyRoute(
      makeRequest(`/api/reports/${id}/history`, { cookie: coach.cookie }),
      idCtx(id),
    );
    expect(res.status).toBe(200);
    const { data } = await res.json();
    expect(data.map((r: { action: string }) => r.action)).toEqual([
      "create",
      "edit",
      "submit",
      "approve",
    ]);
    expect(data[1].changes).toEqual([expect.stringMatching(/^Accuracy \d+ → 9$/)]);
    expect(data[3].actorName).toBe("Test gm-a");
  });
});

describe("audit log", () => {
  it("is append-only", async () => {
    await pendingReport();
    await expect(AuditLog.updateMany({}, { comment: "tampered" })).rejects.toThrow(
      /can't be changed/,
    );
    await expect(AuditLog.deleteMany({})).rejects.toThrow(/can't be changed/);
    expect(await AuditLog.countDocuments()).toBe(1);
  });
});

describe("rate limiting", () => {
  it("applies to report writes", async () => {
    await RateLimit.deleteMany({});
    const { id } = await createDraft();
    expect(id).toBeTruthy();
    expect(await RateLimit.countDocuments()).toBeGreaterThan(0);
  });
});
