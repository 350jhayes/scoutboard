import { expect, test, type Browser, type Page } from "@playwright/test";
import { skillsFor } from "@/lib/reports/config";
import { generatePlayers, type SeedPlayer } from "@/lib/seed/players";
import { generateReports } from "@/lib/seed/reports";
import { expectNoA11yViolations, loginAs, type DemoRoleLabel } from "./helpers";

/**
 * Report workflow end to end, the way users do it: a scout writes and submits, a GM
 * reviews, and everyone sees the result. Each test uses its own player, one with no
 * seeded reports and a low grade, so parallel tests and other specs aren't affected.
 */
const players = generatePlayers();
const seeded = generateReports(players);
const reported = new Set(seeded.reports.map((r) => String(r.player)));
const quiet = players
  .filter((p) => p.sport === "nfl" && !reported.has(String(p._id)))
  .sort((a, b) => a.baselineGrade - b.baselineGrade);
const [approvePlayer, rejectPlayer, a11yPlayer] = quiet as [SeedPlayer, SeedPlayer, SeedPlayer];
const name = (p: SeedPlayer) => `${p.firstName} ${p.lastName}`;

async function asRole(browser: Browser, role: DemoRoleLabel, to: string): Promise<Page> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await loginAs(page, role, to);
  return page;
}

/** Fills in a complete report for `player` on the open editor. */
async function fillReport(page: Page, player: SeedPlayer, grade: number) {
  for (const skill of skillsFor(player.sport, player.position)) {
    await page
      .getByRole("group", { name: skill.label })
      .getByRole("radio", { name: new RegExp(`^${grade} of 10`) })
      .check({ force: true }); // the input is visually hidden behind its styled label
  }
  await page.getByRole("textbox", { name: "Strength 1" }).fill("Competes through the whistle");
  await page
    .getByRole("textbox", { name: "Weakness 1" })
    .fill("Needs to play with better pad level");
  await page
    .getByLabel("Summary")
    .fill("Developmental depth player with real effort. Needs a year of coaching on technique.");
}

async function startReport(page: Page, player: SeedPlayer) {
  await page.getByRole("tab", { name: /Reports/ }).click();
  await page.getByRole("link", { name: "Write a report" }).click();
  await expect(page.getByRole("heading", { name: `Report: ${name(player)}` })).toBeVisible();
}

test.describe("report workflow", () => {
  test("scout creates and submits a report, GM approves it, it shows as approved", async ({
    page,
    browser,
  }) => {
    // Scout writes the report from the player's profile.
    await loginAs(page, "Scout", `/players/${approvePlayer._id}`);
    await startReport(page, approvePlayer);
    await expect(page.getByRole("button", { name: "Save & submit" })).toBeDisabled();
    await fillReport(page, approvePlayer, 4);
    await expect(page.getByText("Complete. It can go to review.")).toBeVisible();
    await page.getByRole("button", { name: "Save & submit" }).click();

    await expect(page).toHaveURL(/\/reports\/[a-f0-9]{24}$/);
    const reportUrl = new URL(page.url()).pathname;
    await expect(page.getByRole("heading", { name: name(approvePlayer) })).toBeVisible();
    await expect(page.getByText("Pending review").first()).toBeVisible();
    // A scout can't approve: no review buttons at all.
    await expect(page.getByRole("button", { name: "Approve" })).toHaveCount(0);

    // GM finds it in the review queue and approves it.
    const gm = await asRole(browser, "General Manager", "/reports?view=queue");
    await gm.getByRole("link", { name: name(approvePlayer), exact: true }).click();
    await expect(gm).toHaveURL(new RegExp(`${reportUrl}$`));
    await gm.getByRole("button", { name: "Approve" }).click();
    const dialog = gm.getByRole("dialog", { name: "Approve report" });
    await dialog.getByLabel("Comment (optional)").fill("Agree with the grade.");
    await dialog.getByRole("button", { name: "Approve" }).click();
    await expect(dialog).toBeHidden();
    await expect(gm.getByText(/Approved by Morgan Reyes/)).toBeVisible();
    await expect(gm.getByRole("list", { name: "Revision history" })).toContainText("approved");
    await gm.context().close();

    // The scout sees it approved, and the player's consensus is now the report's grade.
    await page.reload();
    await expect(page.getByText("Approved", { exact: true }).first()).toBeVisible();
    await page.goto(`/players/${approvePlayer._id}?tab=history`);
    await expect(page.getByRole("list", { name: "Player history" })).toContainText(
      /Morgan Reyes approved a report · consensus [\d.]+ → 4\.0/,
    );
  });

  test("GM rejects with a reason; the author revises and resubmits", async ({ page, browser }) => {
    await loginAs(page, "Analyst", `/players/${rejectPlayer._id}`);
    await startReport(page, rejectPlayer);
    await fillReport(page, rejectPlayer, 5);
    await page.getByRole("button", { name: "Save & submit" }).click();
    await expect(page.getByText("Pending review").first()).toBeVisible();
    const reportUrl = new URL(page.url()).pathname;

    const gm = await asRole(browser, "General Manager", reportUrl);
    await gm.getByRole("button", { name: "Reject" }).click();
    const dialog = gm.getByRole("dialog", { name: "Reject report" });
    await dialog.getByRole("button", { name: "Reject" }).click();
    await expect(dialog.getByText(/At least 10 characters/)).toBeVisible(); // reason required
    await dialog.getByLabel("Reason").fill("Need more film against ranked opponents.");
    await dialog.getByRole("button", { name: "Reject" }).click();
    await expect(gm.getByText(/Rejected by Morgan Reyes/)).toBeVisible();
    await gm.context().close();

    await page.reload();
    await expect(page.getByText("Need more film against ranked opponents.").first()).toBeVisible();
    await page.getByRole("button", { name: "Revise and resubmit" }).click();
    await expect(page.getByRole("link", { name: "Edit" })).toBeVisible();
    await page.getByRole("link", { name: "Edit" }).click();
    await page
      .getByLabel("Summary")
      .fill(
        "Rewatched four ranked games. Effort is real but the technique needs a full year of work.",
      );
    await page.getByRole("button", { name: "Save & submit" }).click();
    await expect(page).toHaveURL(new RegExp(`${reportUrl}$`));
    await expect(page.getByText("Pending review").first()).toBeVisible();
    const timeline = page.getByRole("list", { name: "Revision history" });
    await expect(timeline).toContainText("rejected");
    await expect(timeline).toContainText("reopened for revision");
    await expect(timeline).toContainText("Changed: Summary");
  });
});

test.describe("report permissions", () => {
  test("coaches read approved reports only and can't open the editor", async ({ page }) => {
    await loginAs(page, "Coach", "/reports");
    await expect(page.getByRole("heading", { name: "NFL Scouting Reports" })).toBeVisible();
    await expect(page.getByRole("link", { name: "New report" })).toHaveCount(0);
    const statuses = await page
      .getByRole("table", { name: "Scouting reports" })
      .locator("tbody tr td:nth-child(3)")
      .allTextContents();
    expect(statuses.length).toBeGreaterThan(0);
    expect(new Set(statuses)).toEqual(new Set(["Approved"]));

    await page.goto("/reports/new");
    await expect(page).toHaveURL(/\/forbidden/);
  });

  test("a GM's review queue never contains their own reports", async ({ page }) => {
    await loginAs(page, "General Manager", "/reports?view=queue");
    const authors = await page
      .getByRole("table", { name: "Scouting reports" })
      .locator("tbody tr td:nth-child(4)")
      .allTextContents();
    expect(authors).not.toContain("Morgan Reyes");
  });
});

test.describe("reports accessibility", () => {
  test("reports list, report page and editor have no serious axe violations", async ({ page }) => {
    await loginAs(page, "Scout", "/reports");
    await expect(page.getByRole("table", { name: "Scouting reports" })).toBeVisible();
    await expectNoA11yViolations(page);

    // Open an approved report: approved is final, so parallel tests can't change it.
    await page.goto("/reports?status=approved");
    await page.getByRole("table", { name: "Scouting reports" }).locator("tbody a").first().click();
    await expect(page.getByRole("list", { name: "Revision history" })).toBeVisible();
    await expectNoA11yViolations(page);

    await page.goto(`/reports/new?player=${a11yPlayer._id}`);
    await expect(page.getByRole("heading", { name: `Report: ${name(a11yPlayer)}` })).toBeVisible();
    await expectNoA11yViolations(page);
  });

  test("grades are keyboard operable @responsive", async ({ page }) => {
    await loginAs(page, "Scout", `/reports/new?player=${a11yPlayer._id}`);
    const first = skillsFor(a11yPlayer.sport, a11yPlayer.position)[0]!;
    const group = page.getByRole("group", { name: first.label });
    await group.getByRole("radio", { name: /^5 of 10/ }).focus();
    await page.keyboard.press("Space");
    await page.keyboard.press("ArrowRight");
    await expect(group.getByRole("radio", { name: /^6 of 10/ })).toBeChecked();
  });
});
