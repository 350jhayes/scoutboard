import { expect, test, type Browser, type Page } from "@playwright/test";
import { generatePlayers, type SeedPlayer } from "@/lib/seed/players";
import { expectNoA11yViolations, loginAs, type DemoRoleLabel } from "./helpers";

/**
 * Live boards with two people on the same board, each in their own browser context. Needs
 * a real Ably key (E2E_ABLY_API_KEY, see playwright.config.ts), so it skips without one.
 */
test.skip(!process.env.E2E_ABLY_API_KEY, "Set E2E_ABLY_API_KEY to test live boards");

const nfl = generatePlayers()
  .filter((p) => p.sport === "nfl")
  .sort((a, b) => b.baselineGrade - a.baselineGrade);
const name = (p: SeedPlayer) => `${p.firstName} ${p.lastName}`;

async function openAs(browser: Browser, label: DemoRoleLabel, to: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await loginAs(page, label, to);
  return page;
}

async function playerOrder(page: Page): Promise<string[]> {
  const labels = await page
    .getByRole("button", { name: /^Reorder (?!divider)/ })
    .evaluateAll((els) => els.map((el) => el.getAttribute("aria-label") ?? ""));
  return labels.map((l) => l.replace(/^Reorder /, ""));
}

test("a move by one person appears, highlighted and announced, for another", async ({
  browser,
}) => {
  const gm = await openAs(browser, "General Manager", "/boards");
  const [a, b, c] = nfl.slice(40, 43) as [SeedPlayer, SeedPlayer, SeedPlayer];
  const created = await gm.request.post("/api/boards", {
    data: { name: "E2E live", sport: "nfl" },
  });
  const { id } = (await created.json()).data as { id: string };
  const rows = [a, b, c].map((p) => ({ kind: "player", playerId: String(p._id) }));
  expect((await gm.request.put(`/api/boards/${id}`, { data: { version: 0, rows } })).ok()).toBe(
    true,
  );

  const analyst = await openAs(browser, "Analyst", `/boards/${id}`);
  await gm.goto(`/boards/${id}`);

  // Both are connected and see each other.
  for (const page of [gm, analyst]) {
    const presence = page.getByTestId("board-presence");
    await expect(presence).toContainText("Live");
    await expect(presence.getByRole("list", { name: "Also viewing this board" })).toBeVisible();
  }

  // The GM moves the third player up; the analyst's copy follows without reloading.
  await gm.getByRole("button", { name: `Move ${name(c)} up` }).click();
  await expect(gm.getByRole("status").filter({ hasText: "All changes saved" })).toBeVisible();
  await expect.poll(() => playerOrder(analyst)).toEqual([name(a), name(c), name(b)]);
  await expect(analyst.getByTestId("remote-note")).toContainText(`moved ${name(c)} to #2`);
  await expectNoA11yViolations(analyst);

  // The analyst can carry on editing from the new version (no 409).
  await analyst.getByRole("button", { name: `Move ${name(a)} down` }).click();
  await expect(analyst.getByRole("status").filter({ hasText: "All changes saved" })).toBeVisible();
  await expect.poll(() => playerOrder(gm)).toEqual([name(c), name(a), name(b)]);
});
