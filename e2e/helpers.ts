import AxeBuilder from "@axe-core/playwright";
import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, type BrowserContext, type Page } from "@playwright/test";

/** Demo button labels come from ROLE_LABELS in src/lib/auth/roles.ts. */
export const DEMO_ROLE_LABELS = ["General Manager", "Scout", "Analyst", "Coach", "Admin"] as const;
export type DemoRoleLabel = (typeof DEMO_ROLE_LABELS)[number];

export function authFile(label: DemoRoleLabel): string {
  return path.join(
    import.meta.dirname,
    ".auth",
    `${label.replace(/\s+/g, "-").toLowerCase()}.json`,
  );
}

/** Signs in through the UI. Use only in tests that are about signing in. */
export async function demoLogin(page: Page, label: DemoRoleLabel) {
  await page.goto("/sign-in");
  await page.getByRole("button", { name: label, exact: true }).click();
  await page.waitForURL("**/dashboard");
}

/** Reuses the session saved by auth.setup.ts, then opens `path`. */
export async function loginAs(page: Page, label: DemoRoleLabel, to = "/dashboard") {
  const state = JSON.parse(readFileSync(authFile(label), "utf8")) as {
    cookies: Parameters<BrowserContext["addCookies"]>[0];
  };
  await page.context().addCookies(state.cookies);
  await page.goto(to);
  await page.locator("[data-hydrated]").waitFor();
}

/** Fails on serious or critical WCAG 2.x A/AA violations. */
export async function expectNoA11yViolations(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  const serious = results.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical",
  );
  expect(
    serious,
    JSON.stringify(
      serious.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) })),
      null,
      2,
    ),
  ).toEqual([]);
}
