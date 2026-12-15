import { expect, test } from "@playwright/test";
import type { PlayerAiSummary } from "@/lib/ai/service";
import { generatePlayers } from "@/lib/seed/players";
import { generateReports } from "@/lib/seed/reports";
import { REPORT_STATUSES } from "@/lib/reports/status";
import { expectNoA11yViolations, loginAs } from "./helpers";

/**
 * AI briefings on the player profile. The generate request is answered in the browser
 * (page.route), so these tests never reach the Claude API or spend money.
 */
const players = generatePlayers();
const { reports } = generateReports(players);
const approvedBy = new Map<string, number>();
for (const r of reports) {
  if (r.status === REPORT_STATUSES.APPROVED) {
    approvedBy.set(String(r.player), (approvedBy.get(String(r.player)) ?? 0) + 1);
  }
}
const withApproved = [...approvedBy.entries()].sort((a, b) => b[1] - a[1])[0]!;
const reported = new Set(reports.map((r) => String(r.player)));
// Nobody writes reports on this player in other specs: it has none in the seed either.
const unreported = [...players].reverse().find((p) => !reported.has(String(p._id)))!;

const FAKE: PlayerAiSummary = {
  verdict: "Fake briefing: a polished starter with a high floor.",
  strengths: ["Separates against press", "Reliable hands"],
  concerns: ["Inconsistent as a blocker"],
  disagreements: [],
  confidence: "medium",
  reportCount: withApproved[1],
  model: "claude-opus-5-5",
  generatedAt: new Date().toISOString(),
};

test.describe("AI briefing", () => {
  test("a coach generates a briefing from the approved reports", async ({ page }) => {
    let calls = 0;
    await page.route(`**/api/players/${withApproved[0]}/summary`, async (route) => {
      if (route.request().method() !== "POST") return route.fallback();
      calls++;
      await route.fulfill({ status: 201, json: { data: FAKE } });
    });

    await loginAs(page, "Coach", `/players/${withApproved[0]}?tab=reports`);
    const card = page.getByRole("region", { name: "AI briefing" });
    await expect(card).toContainText(`Combine ${withApproved[1]} approved report`);

    await page.getByRole("button", { name: "Summarize reports" }).click();
    await expect(page.getByText(FAKE.verdict)).toBeVisible();
    await expect(card).toContainText("Separates against press");
    await expect(card).toContainText("Scouts broadly agree.");
    await expect(card).toContainText("AI can make mistakes");
    await expect(page.getByRole("button", { name: "Summarize reports" })).toHaveCount(0);
    expect(calls).toBe(1);
    await expectNoA11yViolations(page);
  });

  test("errors are shown and the button can be retried", async ({ page }) => {
    await page.route(`**/api/players/${withApproved[0]}/summary`, async (route) => {
      if (route.request().method() !== "POST") return route.fallback();
      await route.fulfill({
        status: 429,
        json: {
          error: {
            code: "RATE_LIMITED",
            message: "AI summaries are paused for today. Try again tomorrow.",
          },
        },
      });
    });

    await loginAs(page, "Analyst", `/players/${withApproved[0]}?tab=reports`);
    await page.getByRole("button", { name: "Summarize reports" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "paused for today" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Summarize reports" })).toBeEnabled();
  });

  test("explains that a briefing needs an approved report", async ({ page }) => {
    await loginAs(page, "Scout", `/players/${String(unreported._id)}?tab=reports`);
    await expect(
      page.getByText("Available once a report on this player is approved."),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Summarize reports" })).toHaveCount(0);
  });
});
