import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { chromium, expect, test, type Browser } from "@playwright/test";
import lighthouse, { desktopConfig } from "lighthouse";
import { authFile, loginAs } from "./helpers";

/**
 * Lighthouse audits of the key pages against the production build that E2E serves
 * (`pnpm lighthouse`). Desktop preset; signed-in pages use the saved General Manager
 * session. Fails when performance or accessibility drops below the budget.
 */
const BUDGET = { performance: 90, accessibility: 90 } as const;
const CATEGORIES = ["performance", "accessibility", "best-practices", "seo"] as const;
const DEBUG_PORT = 9333;
const OUT_DIR = path.join(import.meta.dirname, "..", "lighthouse-reports");

type Scores = Record<(typeof CATEGORIES)[number], number>;

test.describe.configure({ mode: "serial" });
test.setTimeout(10 * 60_000);

let browser: Browser;
test.beforeAll(async () => {
  browser = await chromium.launch({ args: [`--remote-debugging-port=${DEBUG_PORT}`] });
});
test.afterAll(async () => {
  await browser.close();
});

test("key pages meet the Lighthouse budget", async ({ page, baseURL }) => {
  // Real ids for the detail pages, taken from the seeded data.
  await loginAs(page, "General Manager", "/boards");
  const boardHref = await page.locator('a[href^="/boards/"]').first().getAttribute("href");
  await page.goto("/players");
  const playerHref = await page.locator('a[href^="/players/"]').first().getAttribute("href");
  expect(boardHref && playerHref, "seeded board and player links").toBeTruthy();

  const state = JSON.parse(readFileSync(authFile("General Manager"), "utf8")) as {
    cookies: { name: string; value: string }[];
  };
  const cookie = state.cookies.map((c) => `${c.name}=${c.value}`).join("; ");

  const pages = [
    { name: "Sign in", path: "/sign-in", signedIn: false },
    { name: "Dashboard", path: "/dashboard", signedIn: true },
    { name: "Players", path: "/players", signedIn: true },
    { name: "Player profile", path: playerHref!, signedIn: true },
    { name: "Big board", path: boardHref!, signedIn: true },
  ];

  mkdirSync(OUT_DIR, { recursive: true });
  const summary: { page: string; path: string; scores: Scores }[] = [];

  for (const target of pages) {
    const result = await lighthouse(
      new URL(target.path, baseURL).href,
      {
        port: DEBUG_PORT,
        output: "html",
        logLevel: "error",
        onlyCategories: [...CATEGORIES],
        extraHeaders: target.signedIn ? { Cookie: cookie } : undefined,
      },
      desktopConfig,
    );
    if (!result) throw new Error(`Lighthouse returned nothing for ${target.path}`);

    const slug = target.name.toLowerCase().replace(/\s+/g, "-");
    writeFileSync(path.join(OUT_DIR, `${slug}.html`), result.report as string);
    // A signed-in page that redirected to /sign-in would audit the wrong page.
    expect(new URL(result.lhr.finalDisplayedUrl).pathname, target.name).toBe(
      new URL(target.path, baseURL).pathname,
    );

    const scores = Object.fromEntries(
      CATEGORIES.map((c) => [c, Math.round((result.lhr.categories[c]?.score ?? 0) * 100)]),
    ) as Scores;
    summary.push({ page: target.name, path: target.path, scores });
    for (const [category, min] of Object.entries(BUDGET)) {
      expect
        .soft(scores[category as keyof typeof BUDGET], `${target.name}: ${category}`)
        .toBeGreaterThanOrEqual(min);
    }
  }

  writeFileSync(path.join(OUT_DIR, "summary.json"), `${JSON.stringify(summary, null, 2)}\n`);
  const rows = summary.map(
    ({ page: name, scores }) =>
      `${name.padEnd(16)} ${CATEGORIES.map((c) => `${c} ${scores[c]}`).join("  ")}`,
  );
  console.info(`Lighthouse scores:\n${rows.join("\n")}`);
});
