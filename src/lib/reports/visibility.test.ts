import { describe, expect, it } from "vitest";
import { ROLES } from "@/lib/auth/roles";
import { REPORT_STATUS_VALUES } from "@/lib/reports/status";
import { canReadReports, canViewReport, visibilityFilter } from "@/lib/reports/visibility";

const me = "me";
const other = "someone-else";

describe("canViewReport", () => {
  it("keeps drafts private to their author, even from admins", () => {
    for (const role of Object.values(ROLES)) {
      expect(canViewReport({ id: me, role }, { authorId: other, status: "draft" }), role).toBe(
        false,
      );
    }
    expect(canViewReport({ id: me, role: ROLES.SCOUT }, { authorId: me, status: "draft" })).toBe(
      true,
    );
  });

  it("shows coaches approved reports only", () => {
    const coach = { id: me, role: ROLES.COACH };
    const visible = REPORT_STATUS_VALUES.filter((status) =>
      canViewReport(coach, { authorId: other, status }),
    );
    expect(visible).toEqual(["approved"]);
  });

  it("shows scouts every submitted report", () => {
    const scout = { id: me, role: ROLES.SCOUT };
    const visible = REPORT_STATUS_VALUES.filter((status) =>
      canViewReport(scout, { authorId: other, status }),
    );
    expect(visible).toEqual(["pending", "approved", "rejected"]);
  });
});

describe("visibilityFilter", () => {
  it("matches own reports or the visible statuses", () => {
    expect(visibilityFilter({ id: me, role: ROLES.COACH })).toEqual({
      $or: [{ author: me }, { status: { $in: ["approved"] } }],
    });
  });
});

describe("canReadReports", () => {
  it("is true for every current role", () => {
    for (const role of Object.values(ROLES)) expect(canReadReports(role), role).toBe(true);
  });
});
