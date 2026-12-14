import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, renameSync } from "node:fs";
import path from "node:path";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { generatePlayers } from "@/lib/seed/players";
import { authFile, loginAs } from "./helpers";

/**
 * README media (`pnpm screenshots`): screenshots of the main screens and a short demo GIF,
 * captured from the production build and seeded demo data that E2E uses. The GIF needs
 * ffmpeg (`brew install ffmpeg`); without it, only the video is saved.
 */
const ROOT = path.join(import.meta.dirname, "..");
const SHOTS = path.join(ROOT, "docs", "screenshots");
const VIDEO_DIR = path.join(ROOT, "test-results", "demo-video");
const GIF = path.join(SHOTS, "demo.gif");
const VIEWPORT = { width: 1440, height: 900 };
const VIDEO = { width: 1280, height: 800 };

const topNfl = generatePlayers()
  .filter((p) => p.sport === "nfl")
  .sort((a, b) => b.baselineGrade - a.baselineGrade)[0]!;

test.describe.configure({ mode: "serial" });
test.use({ viewport: VIEWPORT, colorScheme: "dark" });
test.setTimeout(3 * 60_000);

async function shot(page: Page, name: string) {
  // Let skeletons, charts and the 150ms transitions finish.
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`) });
}

/** Opens the first link on the page to a document (`/<base>/<ObjectId>`). */
async function openFirst(page: Page, base: string) {
  const hrefs = await page
    .locator(`a[href^="/${base}/"]`)
    .evaluateAll((links) => links.map((a) => a.getAttribute("href") ?? ""));
  const href = hrefs.find((h) => new RegExp(`^/${base}/[a-f0-9]{24}$`).test(h));
  expect(href, `a /${base}/:id link`).toBeTruthy();
  await page.goto(href!);
}

test("screenshots", async ({ page }) => {
  mkdirSync(SHOTS, { recursive: true });

  await page.goto("/sign-in");
  await shot(page, "sign-in");

  await loginAs(page, "General Manager", "/dashboard");
  await shot(page, "dashboard");

  await page.goto("/players");
  await shot(page, "players");

  await page.goto(`/players/${String(topNfl._id)}`);
  await expect(page.getByRole("heading", { name: topNfl.lastName })).toBeVisible();
  await shot(page, "player-profile");

  await page.goto("/reports");
  await openFirst(page, "reports");
  await shot(page, "report");

  await page.goto("/boards");
  await page.getByRole("link", { name: "2027 NFL Big Board" }).click();
  await expect(page.getByRole("heading", { name: "2027 NFL Big Board" })).toBeVisible();
  await shot(page, "big-board");

  await page.goto("/watchlists");
  await openFirst(page, "watchlists");
  await shot(page, "watchlist");

  await page.goto("/dashboard");
  await page.locator("[data-hydrated]").waitFor();
  await page.keyboard.press("ControlOrMeta+k");
  await page.keyboard.type(topNfl.lastName);
  await expect(page.getByRole("option", { name: new RegExp(topNfl.lastName) })).toBeVisible();
  await shot(page, "command-palette");
});

test("demo GIF", async ({ browser, baseURL }) => {
  let context: BrowserContext | undefined;
  try {
    context = await browser.newContext({
      baseURL,
      viewport: VIDEO,
      colorScheme: "dark",
      recordVideo: { dir: VIDEO_DIR, size: VIDEO },
    });
    const state = JSON.parse(readFileSync(authFile("General Manager"), "utf8")) as {
      cookies: Parameters<BrowserContext["addCookies"]>[0];
    };
    await context.addCookies(state.cookies);
    const page = await context.newPage();
    const pause = (ms = 900) => page.waitForTimeout(ms);

    // 1. Dashboard → find a player with the command palette.
    await page.goto("/dashboard");
    await page.locator("[data-hydrated]").waitFor();
    await pause(1200);
    await page.keyboard.press("ControlOrMeta+k");
    await page.keyboard.type(topNfl.lastName, { delay: 90 });
    await expect(page.getByRole("option", { name: new RegExp(topNfl.lastName) })).toBeVisible();
    await pause(900);
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { name: topNfl.lastName })).toBeVisible();
    await page.waitForLoadState("networkidle");
    await pause(1800);

    // 2. Big board → reorder with the keyboard, autosaved.
    await page.goto("/boards");
    await page.getByRole("link", { name: "2027 NFL Big Board" }).click();
    await expect(page.getByRole("heading", { name: "2027 NFL Big Board" })).toBeVisible();
    await page.waitForLoadState("networkidle");
    await pause(1200);
    const handle = page.getByRole("button", { name: /^Reorder (?!divider)/ }).first();
    await handle.focus();
    await page.keyboard.press("Space");
    await pause(500);
    for (let i = 0; i < 3; i++) {
      await page.keyboard.press("ArrowDown");
      await pause(450);
    }
    await page.keyboard.press("Space");
    await expect(page.getByRole("status").filter({ hasText: "All changes saved" })).toBeVisible();
    await pause(1800);

    const video = page.video();
    await context.close();
    context = undefined;
    const webm = path.join(VIDEO_DIR, "demo.webm");
    renameSync(await video!.path(), webm);
    toGif(webm);
  } finally {
    await context?.close();
  }
});

function toGif(webm: string) {
  try {
    execFileSync("ffmpeg", ["-version"], { stdio: "ignore" });
  } catch {
    console.warn(`ffmpeg not found: saved ${webm}. Run \`brew install ffmpeg\` and re-run.`);
    return;
  }
  // Two-pass palette for clean colors at a small size.
  execFileSync("ffmpeg", [
    "-y",
    "-loglevel",
    "error",
    "-i",
    webm,
    "-vf",
    "fps=12,scale=960:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128[p];[b][p]paletteuse=dither=bayer:bayer_scale=5",
    "-loop",
    "0",
    GIF,
  ]);
  console.info(`Saved ${path.relative(ROOT, GIF)}`);
}
