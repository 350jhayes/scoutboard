import { expect, test, type Page } from "@playwright/test";
import { generatePlayers } from "@/lib/seed/players";
import { generateReports, seededGrade } from "@/lib/seed/reports";
import { expectNoA11yViolations, loginAs } from "./helpers";

// The demo class is deterministic, so tests can name real rows. Grades come from the
// seeded reports: approvals replace a player's baseline with the reports' consensus.
const seeded = generatePlayers();
const reportData = generateReports(seeded);
const players = seeded.map((p) => ({ ...p, grade: seededGrade(p, reportData) }));
const nfl = players.filter((p) => p.sport === "nfl");
const topNfl = [...nfl].sort((a, b) => b.grade - a.grade)[0]!;
const nbaPlayer = players.find((p) => p.sport === "nba" && p.seasons.length > 1)!;

const table = (page: Page) => page.getByRole("table", { name: /players/i });
const bodyRows = (page: Page) => table(page).locator("tbody tr");

test.describe("players list", () => {
  test.beforeEach(async ({ page }) => {
    await loginAs(page, "Scout");
    await page
      .getByRole("navigation", { name: "Primary" })
      .getByRole("link", { name: "Players" })
      .click();
    await expect(page.getByRole("heading", { name: "NFL Prospects" })).toBeVisible();
  });

  test("shows the first page, best grade first", async ({ page }) => {
    await expect(bodyRows(page)).toHaveCount(25);
    await expect(page.getByText("Showing 1–25 of 90")).toBeVisible();
    await expect(bodyRows(page).first()).toContainText(`${topNfl.firstName} ${topNfl.lastName}`);
    await expect(table(page).getByRole("columnheader", { name: "Grade" })).toHaveAttribute(
      "aria-sort",
      "descending",
    );
  });

  test("search narrows results and is kept in the URL", async ({ page }) => {
    const target = nfl[5]!;
    await page.getByRole("searchbox").fill(`${target.firstName} ${target.lastName}`);
    await expect(page).toHaveURL(/q=/);
    await expect(bodyRows(page).first()).toContainText(target.lastName);

    await page.reload();
    await expect(page.getByRole("searchbox")).toHaveValue(`${target.firstName} ${target.lastName}`);
  });

  test("position filter and empty state with clear", async ({ page }) => {
    await page.getByLabel("Position").selectOption("QB");
    await expect(page).toHaveURL(/pos=QB/);
    await expect(
      page.getByText(`of ${nfl.filter((p) => p.position === "QB").length}`),
    ).toBeVisible();
    for (const cell of await bodyRows(page).locator("td:nth-child(2)").allTextContents())
      expect(cell).toBe("QB");

    await page.getByRole("searchbox").fill("zzzz-nobody");
    await expect(page.getByText("No players match")).toBeVisible();
    await page.getByRole("button", { name: "Clear filters" }).first().click();
    await expect(page).toHaveURL(/\/players$/);
    await expect(bodyRows(page)).toHaveCount(25);
    await expect(page.getByRole("searchbox")).toHaveValue("");
  });

  test("sorting by a column updates the URL and aria-sort", async ({ page }) => {
    await table(page).getByRole("button", { name: "Player" }).click();
    await expect(page).toHaveURL(/sort=name/);
    await expect(table(page).getByRole("columnheader", { name: "Player" })).toHaveAttribute(
      "aria-sort",
      "ascending",
    );
    const byName = [...nfl].sort(
      (a, b) => a.lastName.localeCompare(b.lastName) || a.firstName.localeCompare(b.firstName),
    );
    await expect(bodyRows(page).first()).toContainText(byName[0]!.lastName);
  });

  test("pagination moves between pages", async ({ page }) => {
    await page.getByRole("link", { name: "Next page" }).click();
    await expect(page).toHaveURL(/page=2/);
    await expect(page.getByText("Showing 26–50 of 90")).toBeVisible();
    await page.goBack();
    await expect(page.getByText("Showing 1–25 of 90")).toBeVisible();
  });

  test("sport toggle switches to NBA prospects", async ({ page }) => {
    await page.getByText("NBA", { exact: true }).click();
    await expect(page.getByRole("heading", { name: "NBA Prospects" })).toBeVisible();
    await expect(page.getByText("Showing 1–25 of 60")).toBeVisible();
    await expect(table(page).getByRole("columnheader", { name: "WING" })).toBeVisible();
  });
});

test.describe("player profile", () => {
  test("opens from the list with header, stats and measurements", async ({ page }) => {
    await loginAs(page, "Coach", "/players"); // the most limited role can still read players
    await bodyRows(page)
      .first()
      .getByRole("link", { name: `${topNfl.firstName} ${topNfl.lastName}`, exact: true })
      .click();

    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      `${topNfl.firstName}${topNfl.lastName}`,
    );
    await expect(
      page.getByRole("img", { name: new RegExp(`Grade ${topNfl.grade}`) }).first(),
    ).toBeVisible();
    await expect(page.getByRole("table", { name: "Season stats" }).locator("tbody tr")).toHaveCount(
      topNfl.seasons.length,
    );
    await expect(page.getByText("Arm length").first()).toBeVisible();
  });

  test("tabs work by keyboard and are kept in the URL", async ({ page }) => {
    await loginAs(page, "Analyst", `/players/${nbaPlayer._id}`);
    await page.getByRole("tab", { name: "Stats" }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("tab", { name: "Reports" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(page).toHaveURL(/tab=reports/);

    await page.reload();
    await expect(page.getByRole("tab", { name: "Reports" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(page.getByText("No scouting reports yet")).toBeVisible();
  });

  test("shows a trend chart for multi-season players", async ({ page }) => {
    await loginAs(page, "General Manager", `/players/${nbaPlayer._id}`);
    await expect(page.getByRole("img", { name: /Points per game by season/ })).toBeVisible();
  });

  test("unknown player shows a not-found page", async ({ page }) => {
    // The profile streams behind a loading skeleton, so Next sends 200 + noindex rather
    // than a 404 status once streaming has begun. Assert what the user and crawlers see.
    await loginAs(page, "Scout", "/players/6650f0c1a2b3c4d5e6f70812");
    await expect(page.locator('meta[name="robots"][content*="noindex"]').first()).toBeAttached();
    await expect(page.getByRole("heading", { name: "Player not found" })).toBeVisible();
  });
});

test("⌘K jumps to any player by name", async ({ page }) => {
  await loginAs(page, "Scout");
  await page.keyboard.press("ControlOrMeta+k");
  await page.keyboard.type(`${nbaPlayer.firstName} ${nbaPlayer.lastName}`);
  const option = page.getByRole("option", {
    name: new RegExp(`${nbaPlayer.firstName} ${nbaPlayer.lastName}`),
  });
  await expect(option).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(new RegExp(`/players/${nbaPlayer._id}`));
});

test.describe("players accessibility @responsive", () => {
  test("list and profile have no serious WCAG violations", async ({ page }) => {
    await loginAs(page, "Scout");
    await page.goto("/players");
    await expect(bodyRows(page)).toHaveCount(25);
    await expectNoA11yViolations(page);

    await page.goto(`/players/${topNfl._id}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      `${topNfl.firstName}${topNfl.lastName}`,
    );
    await expectNoA11yViolations(page);
  });
});
