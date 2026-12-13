import { expect, test, type Page } from "@playwright/test";
import { generateBoards } from "@/lib/seed/boards";
import { generatePlayers, type SeedPlayer } from "@/lib/seed/players";
import { expectNoA11yViolations, loginAs } from "./helpers";

/**
 * Big boards and watchlists end to end. Tests that change a board build their own through
 * the API first, so parallel tests (and other specs) never fight over the seeded boards.
 */
const players = generatePlayers();
const nfl = players
  .filter((p) => p.sport === "nfl")
  .sort((a, b) => b.baselineGrade - a.baselineGrade);
const name = (p: SeedPlayer) => `${p.firstName} ${p.lastName}`;
const seeded = generateBoards(players);

/** Creates an NFL board with one tier and `picks` in order. Needs an editor's session. */
async function makeBoard(page: Page, title: string, picks: SeedPlayer[]): Promise<string> {
  const created = await page.request.post("/api/boards", { data: { name: title, sport: "nfl" } });
  expect(created.status()).toBe(201);
  const { id } = (await created.json()).data as { id: string };
  const rows = [
    { kind: "tier", id: "t1", label: "Tier 1 · Blue chip" },
    ...picks.map((p) => ({ kind: "player", playerId: String(p._id) })),
  ];
  const saved = await page.request.put(`/api/boards/${id}`, { data: { version: 0, rows } });
  expect(saved.status()).toBe(200);
  return id;
}

const playerHandles = (page: Page) => page.getByRole("button", { name: /^Reorder (?!divider)/ });

async function playerOrder(page: Page): Promise<string[]> {
  const labels = await playerHandles(page).evaluateAll((els) =>
    els.map((el) => el.getAttribute("aria-label") ?? ""),
  );
  return labels.map((l) => l.replace(/^Reorder /, ""));
}

// The page also has dnd-kit's and Next's own live regions, so match the save status by text.
async function expectSaved(page: Page) {
  await expect(page.getByRole("status").filter({ hasText: "All changes saved" })).toBeVisible();
}

test.describe("big boards", () => {
  test("a GM reorders players with the keyboard and the order persists", async ({ page }) => {
    await loginAs(page, "General Manager", "/boards");
    const [a, b, c] = nfl.slice(20, 23) as [SeedPlayer, SeedPlayer, SeedPlayer];
    const id = await makeBoard(page, "E2E keyboard board", [a, b, c]);
    await page.goto(`/boards/${id}`);
    await expect.poll(() => playerOrder(page)).toEqual([name(a), name(b), name(c)]);

    // Wait for each screen-reader announcement before the next key, as a user would hear
    // them; pressing keys faster than dnd-kit reacts makes slow CI machines drop the move.
    const announcer = page.getByRole("status").filter({ hasText: name(a) });
    await page.getByRole("button", { name: `Reorder ${name(a)}` }).focus();
    await page.keyboard.press("Space");
    await expect(announcer).toContainText("Picked up");
    await page.keyboard.press("ArrowDown");
    await expect(announcer).toContainText("moved to position 3");
    await page.keyboard.press("Space");
    await expect(announcer).toContainText("dropped at position 3");
    await expectSaved(page);

    await page.reload();
    await expect.poll(() => playerOrder(page)).toEqual([name(b), name(a), name(c)]);
  });

  test("an analyst adds, moves and renames a tier and adds a player", async ({ page }) => {
    await loginAs(page, "Analyst", "/boards");
    const [a, b, c, d] = nfl.slice(30, 34) as [SeedPlayer, SeedPlayer, SeedPlayer, SeedPlayer];
    const id = await makeBoard(page, "E2E tier board", [a, b, c]);
    await page.goto(`/boards/${id}`);

    await page.getByRole("button", { name: "Add tier" }).click();
    await expectSaved(page);
    await page.getByRole("button", { name: /^Move divider Tier 2 .* up$/ }).click();
    await expectSaved(page);
    await page.getByRole("button", { name: /^Rename tier Tier 2/ }).click();
    await page.getByRole("textbox", { name: "Tier name" }).fill("Tier 2 · Reaches");
    await page.keyboard.press("Enter");
    await expectSaved(page);

    await page.getByRole("button", { name: "Add player" }).click();
    const picker = page.getByRole("dialog", { name: "Add an NFL player" });
    await picker.getByRole("combobox").fill(d.lastName);
    await picker.getByRole("option", { name: new RegExp(name(d)) }).click();
    await expectSaved(page);

    await page.reload();
    await expect.poll(() => playerOrder(page)).toEqual([name(a), name(b), name(c), name(d)]);
    const tier2 = page.getByRole("row").filter({ hasText: "Tier 2 · Reaches" });
    await expect(tier2).toContainText("2 players"); // c and d sit below the moved divider
  });

  test("a GM creates and deletes a board from the UI", async ({ page }) => {
    await loginAs(page, "General Manager", "/boards");
    await page.getByRole("button", { name: "New board" }).click();
    await page.getByRole("textbox", { name: "Name" }).fill("E2E throwaway board");
    await page.getByRole("button", { name: "Create board" }).click();
    await expect(page.getByRole("heading", { name: "E2E throwaway board" })).toBeVisible();
    await expect(page.getByText("No players on this board yet")).toBeVisible();

    await page.getByRole("button", { name: "Delete", exact: true }).click();
    await page.getByRole("button", { name: "Delete board" }).click();
    await page.waitForURL("**/boards");
    await expect(page.getByRole("link", { name: "E2E throwaway board" })).toHaveCount(0);
  });

  test("a stale board shows a conflict and reloads to the newer order", async ({ page }) => {
    await loginAs(page, "General Manager", "/boards");
    const [a, b] = nfl.slice(40, 42) as [SeedPlayer, SeedPlayer];
    const id = await makeBoard(page, "E2E conflict board", [a, b]);
    await page.goto(`/boards/${id}`);

    // Someone else saves first (version 1 → 2): our copy is now stale.
    const other = await page.request.put(`/api/boards/${id}`, {
      data: { version: 1, rows: [{ kind: "player", playerId: String(b._id) }] },
    });
    expect(other.status()).toBe(200);

    await page.getByRole("button", { name: `Move ${name(a)} down` }).click();
    const alert = page.getByRole("alert").filter({ hasText: "wasn't saved" });
    await expect(alert).toContainText("changed since you opened it");
    expect(await playerOrder(page)).toEqual([name(a), name(b)]); // rolled back

    await alert.getByRole("button", { name: "Reload board" }).click();
    await expect.poll(() => playerOrder(page)).toEqual([name(b)]);
  });

  test("scouts and coaches see boards read-only", async ({ browser }) => {
    for (const role of ["Scout", "Coach"] as const) {
      const page = await (await browser.newContext()).newPage();
      await loginAs(page, role, "/boards");
      await page.getByRole("link", { name: "2027 NFL Big Board" }).click();
      await expect(page.getByText("View only")).toBeVisible();
      await expect(page.getByRole("button", { name: "Add player" })).toHaveCount(0);
      await expect(playerHandles(page)).toHaveCount(0);
      await expect(page.getByRole("row").filter({ hasText: "Tier 1" })).toBeVisible();
      await page.context().close();
    }
  });
});

test.describe("watchlists", () => {
  test("watching a player adds them to your default watchlist", async ({ page }) => {
    const mine = seeded.watchlists.find((w) => w.owner === "demoAnalyst" && w.isDefault)!;
    const onList = new Set(mine.players.map((e) => String(e.player)));
    const player = nfl.find((p) => !onList.has(String(p._id)) && p.baselineGrade < 6)!;

    await loginAs(page, "Analyst", `/players/${String(player._id)}`);
    await page.getByRole("button", { name: "Watch", exact: true }).click();
    await expect(page.getByRole("button", { name: "Watching" })).toBeEnabled();

    await page.goto("/watchlists");
    await page.getByRole("link", { name: "My watchlist" }).click();
    const row = page.getByRole("row").filter({ hasText: name(player) });
    await expect(row).toBeVisible();

    await row.getByRole("button", { name: `Remove ${name(player)} from this watchlist` }).click();
    await expect(row).toHaveCount(0);
  });

  test("shared watchlists are visible to other staff, read-only", async ({ page }) => {
    await loginAs(page, "Coach", "/watchlists");
    await page.getByRole("link", { name: "QB Room 2027" }).click();
    await expect(page.getByText(/^Shared by /)).toBeVisible();
    await expect(page.getByRole("button", { name: "Edit" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^Remove / })).toHaveCount(0);
    await expect(page.getByRole("row")).toHaveCount(9); // header + 8 quarterbacks
  });
});

test("boards and watchlists pages have no accessibility violations", async ({ page }) => {
  await loginAs(page, "General Manager", "/boards");
  await expectNoA11yViolations(page);
  await page.getByRole("link", { name: "2027 NFL Big Board" }).click();
  await expect(playerHandles(page).first()).toBeVisible();
  await expectNoA11yViolations(page);
  await page.goto("/watchlists");
  await expectNoA11yViolations(page);
  await page.getByRole("link", { name: "QB Room 2027" }).click();
  await expect(page.getByRole("row").nth(1)).toBeVisible();
  await expectNoA11yViolations(page);
});
