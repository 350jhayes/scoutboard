import { expect, test } from "@playwright/test";
import { demoLogin, expectNoA11yViolations } from "./helpers";

test.describe("app shell", () => {
  test("Cmd/Ctrl+K opens the command palette and navigates", async ({ page }) => {
    await demoLogin(page, "Admin");
    await page.keyboard.press("ControlOrMeta+k");
    const palette = page.getByRole("dialog", { name: "Command palette" });
    await expect(palette).toBeVisible();
    await expect(palette.getByRole("combobox")).toBeFocused();

    await page.keyboard.type("users");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/admin\/users$/);
    await expect(palette).toBeHidden();
  });

  test("sport toggle switches the war room and persists across reloads", async ({ page }) => {
    await demoLogin(page, "General Manager");
    await expect(page.getByRole("heading", { name: "NFL War Room" })).toBeVisible();

    await page.getByText("NBA", { exact: true }).click();
    await expect(page.getByRole("heading", { name: "NBA War Room" })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("heading", { name: "NBA War Room" })).toBeVisible();
  });

  test("left rail collapses and remembers it", async ({ page }) => {
    await demoLogin(page, "Analyst");
    await page.getByRole("button", { name: "Collapse navigation" }).click();
    await page.reload();
    await expect(page.getByRole("button", { name: "Expand navigation" })).toBeVisible();
  });

  test("keyboard users can skip to content", async ({ page }) => {
    await demoLogin(page, "Coach");
    await page.keyboard.press("Tab");
    const skip = page.getByRole("link", { name: "Skip to content" });
    await expect(skip).toBeFocused();
  });

  test("custom 404 page", async ({ page }) => {
    await demoLogin(page, "Scout");
    const res = await page.goto("/definitely-not-a-page");
    expect(res?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "Off the board" })).toBeVisible();
  });
});

test.describe("accessibility @responsive", () => {
  test("sign-in page has no serious WCAG violations", async ({ page }) => {
    await page.goto("/sign-in");
    await expectNoA11yViolations(page);
  });

  test("dashboard has no serious WCAG violations", async ({ page }) => {
    await demoLogin(page, "General Manager");
    await expectNoA11yViolations(page);
  });

  test("users table has no serious WCAG violations", async ({ page }) => {
    await demoLogin(page, "Admin");
    await page.goto("/admin/users");
    await expect(page.getByRole("table", { name: "Users" })).toBeVisible();
    await expectNoA11yViolations(page);
  });
});
