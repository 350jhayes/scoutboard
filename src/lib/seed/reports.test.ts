import { describe, expect, it } from "vitest";
import { AUDIT_ACTIONS } from "@/lib/audit/actions";
import { SKILLS, skillsFor } from "@/lib/reports/config";
import { consensusGrade, overallGrade } from "@/lib/reports/grades";
import { REPORT_STATUS_VALUES } from "@/lib/reports/status";
import { submitIssues } from "@/lib/reports/workflow";
import { generatePlayers } from "@/lib/seed/players";
import { SKILL_PHRASES } from "@/lib/seed/report-catalog";
import { generateReports, seededGrade } from "@/lib/seed/reports";

const players = generatePlayers();
const now = new Date("2027-03-01T12:00:00Z");
const data = generateReports(players, { now });

describe("synthetic report generator", () => {
  it("has strength and weakness phrases for every skill", () => {
    const missing = Object.values(SKILLS)
      .flat()
      .filter((s) => !SKILL_PHRASES[s.key]);
    expect(missing.map((s) => s.key)).toEqual([]);
  });

  it("generates 40 reports in every workflow state", () => {
    expect(data.reports).toHaveLength(40);
    const counts = Object.fromEntries(
      REPORT_STATUS_VALUES.map((s) => [s, data.reports.filter((r) => r.status === s).length]),
    );
    expect(counts).toEqual({ draft: 5, pending: 8, approved: 21, rejected: 6 });
  });

  it("is deterministic for a given seed and time", () => {
    const again = generateReports(players, { now });
    expect(again.reports.map((r) => [String(r._id), r.overall, r.status])).toEqual(
      data.reports.map((r) => [String(r._id), r.overall, r.status]),
    );
  });

  it("gives the demo scout something in every state", () => {
    const mine = new Set(data.reports.filter((r) => r.author === "demoScout").map((r) => r.status));
    expect([...mine].sort()).toEqual(["approved", "draft", "pending", "rejected"]);
  });

  it("only submits complete reports", () => {
    for (const r of data.reports.filter((r) => r.status !== "draft")) {
      expect(submitIssues({ ...r, authorId: r.author }), r.playerName).toEqual([]);
    }
  });

  it("compares players with prospects of a similar grade at the same position", () => {
    const byId = new Map(players.map((p) => [String(p._id), p]));
    for (const r of data.reports.filter((r) => r.comparisonPlayer)) {
      const player = byId.get(String(r.player))!;
      const comp = byId.get(String(r.comparisonPlayer))!;
      expect(comp.position).toBe(player.position);
      const gap = (p: (typeof players)[number]) => Math.abs(p.baselineGrade - player.baselineGrade);
      const closer = players.filter(
        (p) => p.position === player.position && p !== player && gap(p) < gap(comp),
      );
      expect(closer.length).toBeLessThan(3);
    }
  });

  it("stores the overall grade the model would calculate", () => {
    for (const r of data.reports) {
      expect(r.overall).toBe(overallGrade(skillsFor(r.sport, r.position), r.skills));
    }
  });

  it("has a contiguous revision history ending at the report's version and status", () => {
    for (const r of data.reports) {
      const revs = data.revisions.filter((v) => String(v.report) === String(r._id));
      expect(revs.map((v) => v.version)).toEqual(revs.map((_, i) => i));
      expect(revs.at(-1)!.version).toBe(r.version);
      expect(revs.at(-1)!.toStatus).toBe(r.status);
      expect(revs[0]!.action).toBe("create");
      expect(revs.every((v) => v.createdAt <= now)).toBe(true);
    }
  });

  it("audits every approval and rejection, by a reviewer", () => {
    for (const r of data.reports.filter(
      (r) => r.status === "approved" || r.status === "rejected",
    )) {
      const audit = data.audits.find(
        (a) =>
          String(a.target) === String(r._id) &&
          (a.action === AUDIT_ACTIONS.REPORT_APPROVE || a.action === AUDIT_ACTIONS.REPORT_REJECT),
      );
      expect(audit, r.playerName).toBeDefined();
      expect(["demoGm", "demoAdmin"]).toContain(audit!.actor);
      expect(audit!.actor).toBe(r.review!.reviewer);
    }
  });

  it("sets each player's grade to the mean of their approved reports", () => {
    for (const p of players) {
      const approved = data.reports
        .filter((r) => String(r.player) === String(p._id) && r.status === "approved")
        .map((r) => r.overall!);
      expect(seededGrade(p, data)).toBe(consensusGrade(approved, p.baselineGrade));
    }
  });
});
