import { describe, expect, it } from "vitest";
import { ROLES, type Role } from "@/lib/auth/roles";
import { skillsFor } from "@/lib/reports/config";
import { REPORT_STATUSES, type ReportStatus } from "@/lib/reports/status";
import {
  authorize,
  availableActions,
  decide,
  submitIssues,
  type WorkflowAction,
  type WorkflowReport,
} from "@/lib/reports/workflow";
import { SPORTS } from "@/lib/sport";

const AUTHOR = "author-1";
const OTHER = "other-1";

const fullSkills = skillsFor(SPORTS.NFL, "QB").map((s) => ({ key: s.key, grade: 7 }));

function report(status: ReportStatus, overrides: Partial<WorkflowReport> = {}): WorkflowReport {
  return {
    authorId: AUTHOR,
    status,
    sport: SPORTS.NFL,
    position: "QB",
    skills: fullSkills,
    strengths: ["Quick release"],
    weaknesses: ["Locks onto first read"],
    summary: "Accurate rhythm passer with starter traits who needs to speed up his progressions.",
    ...overrides,
  };
}

const actor = (role: Role, id = OTHER) => ({ id, role });

describe("authorize", () => {
  it("lets only gm and admin review", () => {
    const pending = report(REPORT_STATUSES.PENDING);
    for (const role of Object.values(ROLES)) {
      const expected = role === ROLES.GM || role === ROLES.ADMIN;
      expect(authorize("approve", actor(role), pending).ok, role).toBe(expected);
      expect(authorize("reject", actor(role), pending).ok, role).toBe(expected);
    }
  });

  it("denies a scout approving with FORBIDDEN", () => {
    expect(authorize("approve", actor(ROLES.SCOUT), report(REPORT_STATUSES.PENDING))).toEqual(
      expect.objectContaining({ ok: false, reason: "FORBIDDEN" }),
    );
  });

  it("stops a reviewer from approving their own report", () => {
    const own = report(REPORT_STATUSES.PENDING);
    expect(authorize("approve", actor(ROLES.GM, AUTHOR), own)).toEqual(
      expect.objectContaining({ ok: false, reason: "SELF_REVIEW" }),
    );
    expect(authorize("reject", actor(ROLES.ADMIN, AUTHOR), own)).toEqual(
      expect.objectContaining({ ok: false, reason: "SELF_REVIEW" }),
    );
  });

  it("lets only the author edit, submit and revise", () => {
    expect(authorize("edit", actor(ROLES.SCOUT), report("draft"))).toEqual(
      expect.objectContaining({ ok: false, reason: "NOT_AUTHOR" }),
    );
    expect(authorize("submit", actor(ROLES.ADMIN), report("draft")).ok).toBe(false);
    expect(authorize("revise", actor(ROLES.GM), report("rejected")).ok).toBe(false);
    expect(authorize("edit", actor(ROLES.SCOUT, AUTHOR), report("draft")).ok).toBe(true);
  });

  it("denies a coach anything, even on their own id", () => {
    for (const action of ["edit", "submit", "revise"] as const) {
      expect(authorize(action, actor(ROLES.COACH, AUTHOR), report("draft")).ok).toBe(false);
    }
  });

  it.each<[WorkflowAction, ReportStatus, ReportStatus | null]>([
    ["edit", "draft", "draft"],
    ["edit", "pending", null],
    ["edit", "approved", null],
    ["edit", "rejected", null],
    ["submit", "draft", "pending"],
    ["submit", "pending", null],
    ["submit", "rejected", null],
    ["revise", "rejected", "draft"],
    ["revise", "approved", null],
    ["revise", "draft", null],
  ])("author: %s from %s → %s", (action, from, to) => {
    const result = authorize(action, actor(ROLES.SCOUT, AUTHOR), report(from));
    expect(result).toEqual(
      to ? { ok: true, to } : expect.objectContaining({ reason: "INVALID_STATE" }),
    );
  });

  it.each<[WorkflowAction, ReportStatus, ReportStatus | null]>([
    ["approve", "pending", "approved"],
    ["reject", "pending", "rejected"],
    ["approve", "draft", null],
    ["approve", "approved", null],
    ["approve", "rejected", null],
    ["reject", "approved", null],
    ["reject", "draft", null],
  ])("reviewer: %s from %s → %s", (action, from, to) => {
    const result = authorize(action, actor(ROLES.GM), report(from));
    expect(result).toEqual(
      to ? { ok: true, to } : expect.objectContaining({ reason: "INVALID_STATE" }),
    );
  });

  it("checks permission before state, so a scout learns nothing about the state", () => {
    expect(authorize("approve", actor(ROLES.SCOUT), report("approved"))).toEqual(
      expect.objectContaining({ reason: "FORBIDDEN" }),
    );
  });
});

describe("submitIssues", () => {
  it("is empty for a complete report", () => {
    expect(submitIssues(report("draft"))).toEqual([]);
  });

  it("lists everything that's missing", () => {
    const issues = submitIssues(
      report("draft", {
        skills: fullSkills.slice(1),
        strengths: [],
        weaknesses: [],
        summary: "Short.",
      }),
    );
    expect(issues).toHaveLength(4);
    expect(issues[0]).toBe("Grade every skill");
  });

  it("uses the skills for the player's position", () => {
    // QB skill grades don't cover an NBA guard's skills.
    expect(submitIssues(report("draft", { sport: SPORTS.NBA, position: "PG" }))).toContain(
      "Grade every skill",
    );
  });
});

describe("decide", () => {
  it("blocks submitting an incomplete report and returns the issues", () => {
    const result = decide("submit", actor(ROLES.SCOUT, AUTHOR), report("draft", { strengths: [] }));
    expect(result).toEqual({
      ok: false,
      reason: "INCOMPLETE",
      message: expect.any(String),
      issues: ["Add at least one strength"],
    });
  });

  it("requires a real comment to reject", () => {
    const pending = report("pending");
    expect(decide("reject", actor(ROLES.GM), pending)).toEqual(
      expect.objectContaining({ reason: "COMMENT_REQUIRED" }),
    );
    expect(decide("reject", actor(ROLES.GM), pending, { comment: "   too short  " }).ok).toBe(
      false,
    );
    expect(
      decide("reject", actor(ROLES.GM), pending, { comment: "Needs more film on his processing." }),
    ).toEqual({ ok: true, to: "rejected" });
  });

  it("approves without a comment", () => {
    expect(decide("approve", actor(ROLES.GM), report("pending"))).toEqual({
      ok: true,
      to: "approved",
    });
  });

  it("reports authorization failures before content problems", () => {
    expect(decide("submit", actor(ROLES.SCOUT), report("draft", { strengths: [] }))).toEqual(
      expect.objectContaining({ reason: "NOT_AUTHOR" }),
    );
  });
});

describe("availableActions", () => {
  it("offers the author edit and submit on a draft", () => {
    expect(availableActions(actor(ROLES.SCOUT, AUTHOR), report("draft"))).toEqual([
      "edit",
      "submit",
    ]);
  });

  it("offers a GM approve and reject on someone else's pending report", () => {
    expect(availableActions(actor(ROLES.GM), report("pending"))).toEqual(["approve", "reject"]);
  });

  it("offers nothing once approved", () => {
    expect(availableActions(actor(ROLES.SCOUT, AUTHOR), report("approved"))).toEqual([]);
    expect(availableActions(actor(ROLES.ADMIN), report("approved"))).toEqual([]);
  });

  it("offers the author revise on a rejected report", () => {
    expect(availableActions(actor(ROLES.ANALYST, AUTHOR), report("rejected"))).toEqual(["revise"]);
  });
});
