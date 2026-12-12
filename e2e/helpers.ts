import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

/** Demo button labels come from ROLE_LABELS in src/lib/auth/roles.ts. */
export type DemoRoleLabel = "General Manager" | "Scout" | "Analyst" | "Coach" | "Admin";

export async function demoLogin(page: Page, label: DemoRoleLabel) {
  await page.goto("/sign-in");
  await page.getByRole("button", { name: label, exact: true }).click();
  await page.waitForURL("**/dashboard");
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
