import { expect, test } from "@playwright/test";
import { demoLogin } from "./helpers";

test.describe("route protection", () => {
  test("signed-out visitors are sent to sign-in, then back where they were going", async ({
    page,
  }) => {
    await page.goto("/admin/users");
    await expect(page).toHaveURL(/\/sign-in\?callbackUrl=%2Fadmin%2Fusers/);

    await page.getByLabel("Email").fill("demo-admin@scoutboard.dev");
    await page.getByLabel("Password").fill("scoutboard-demo");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();

    await expect(page).toHaveURL(/\/admin\/users$/);
    await expect(page.getByRole("heading", { name: "Users" })).toBeVisible();
  });

  test("API routes return the JSON error shape, not a redirect", async ({ request }) => {
    const res = await request.get("/api/me");
    expect(res.status()).toBe(401);
    expect(await res.json()).toEqual({
      error: { code: "UNAUTHENTICATED", message: "You must be signed in" },
    });
  });
});

test.describe("sign in", () => {
  test("wrong password shows an error and resets the button", async ({ page }) => {
    await page.goto("/sign-in");
    await page.getByLabel("Email").fill("demo-gm@scoutboard.dev");
    await page.getByLabel("Password").fill("wrong-password");
    const submit = page.getByRole("button", { name: "Sign in", exact: true });
    await submit.click();

    await expect(page.locator("#signin-error")).toHaveText("Email or password is incorrect.");
    await expect(submit).toBeEnabled();
  });

  test("client-side validation flags a bad email", async ({ page }) => {
    await page.goto("/sign-in");
    await page.getByLabel("Email").fill("not-an-email");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page.getByText("Enter a valid email address")).toBeVisible();
    await expect(page.getByLabel("Email")).toHaveAttribute("aria-invalid", "true");
  });

  for (const role of ["General Manager", "Scout", "Analyst", "Coach", "Admin"] as const) {
    test(`demo login as ${role}`, async ({ page }) => {
      await demoLogin(page, role);
      await expect(page.getByText(`· ${role}`)).toBeVisible();
    });
  }

  test("sign out returns to sign-in and protects pages again", async ({ page }) => {
    await demoLogin(page, "Scout");
    await page.getByRole("button", { name: /Dana Whitfield/ }).click();
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/sign-in/);

    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/sign-in/);
  });
});

test.describe("roles", () => {
  test("a scout cannot open /admin and doesn't see the link", async ({ page }) => {
    await demoLogin(page, "Scout");
    await expect(
      page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "Users" }),
    ).toHaveCount(0);

    await page.goto("/admin/users");
    await expect(page).toHaveURL(/\/forbidden$/);
    await expect(page.getByRole("heading", { name: "Access denied" })).toBeVisible();
  });

  test("an admin sees every demo account and seeded staff in the users table", async ({ page }) => {
    await demoLogin(page, "Admin");
    await page
      .getByRole("navigation", { name: "Primary" })
      .getByRole("link", { name: "Users" })
      .click();

    const table = page.getByRole("table", { name: "Users" });
    // Header + 5 demo users + 2 seeded staff scouts (report authors, not demo logins).
    await expect(table.getByRole("row")).toHaveCount(8);
    await table.getByRole("button", { name: "Name" }).click();
    await expect(table.getByRole("columnheader", { name: "Name" })).toHaveAttribute(
      "aria-sort",
      "ascending",
    );
  });
});
