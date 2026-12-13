import { test as setup } from "@playwright/test";
import { DEMO_ROLE_LABELS, authFile, demoLogin } from "./helpers";

/**
 * Signs in once per demo role and saves the session cookies. Other specs reuse them via
 * loginAs(), so the suite doesn't hit the (real) sign-in rate limit and runs faster.
 */
for (const label of DEMO_ROLE_LABELS) {
  setup(`sign in as ${label}`, async ({ page }) => {
    await demoLogin(page, label);
    await page.context().storageState({ path: authFile(label) });
  });
}
