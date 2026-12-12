/**
 * The full demo seed against a real database: every document passes its model's
 * validation, and re-running it (the nightly reset) gives the same data.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { seedDemoData } from "@/lib/seed";
import { generatePlayers } from "@/lib/seed/players";
import { generateReports, seededGrade } from "@/lib/seed/reports";
import { AuditLog } from "@/models/AuditLog";
import { Player } from "@/models/Player";
import { Report } from "@/models/Report";
import { ReportRevision } from "@/models/ReportRevision";
import { User } from "@/models/User";
import { startTestDb, stopTestDb } from "../helpers/db";

beforeAll(startTestDb);
afterAll(stopTestDb);

describe("seedDemoData", () => {
  it("seeds users, players, reports, revisions and audit entries", async () => {
    const summary = await seedDemoData();
    expect(summary).toEqual({ users: 7, players: 150, reports: 40 });
    expect(await User.countDocuments()).toBe(7);
    expect(await Report.countDocuments()).toBe(40);
    expect(await ReportRevision.countDocuments()).toBeGreaterThan(80);
    expect(await AuditLog.countDocuments({ action: "report.approve" })).toBe(
      await Report.countDocuments({ status: "approved" }),
    );
  });

  it("applies consensus grades to players", async () => {
    const players = generatePlayers();
    const data = generateReports(players);
    const graded = players.filter((p) => data.grades.has(String(p._id)));
    expect(graded.length).toBeGreaterThan(10);
    for (const p of graded) {
      const doc = await Player.findById(p._id).lean();
      expect(doc!.grade).toBe(seededGrade(p, data));
      expect(doc!.baselineGrade).toBe(p.baselineGrade);
    }
  });

  it("is idempotent", async () => {
    const ids = (await Report.find().select("_id").sort({ _id: 1 }).lean()).map(String);
    await seedDemoData();
    expect((await Report.find().select("_id").sort({ _id: 1 }).lean()).map(String)).toEqual(ids);
    expect(await User.countDocuments()).toBe(7);
  });
});
