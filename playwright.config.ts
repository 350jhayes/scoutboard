import { defineConfig, devices } from "@playwright/test";

/**
 * E2E runs against a production build (`next build && next start`) backed by a
 * throwaway, seeded MongoDB, so it tests what actually ships.
 */
const APP_PORT = 3100;
const DB_PORT = 27019;
const baseURL = `http://localhost:${APP_PORT}`;

const appEnv = {
  MONGODB_URI: `mongodb://127.0.0.1:${DB_PORT}/scoutboard`,
  AUTH_SECRET: process.env.AUTH_SECRET ?? "e2e-secret-e2e-secret-e2e-secret-0123456",
  AUTH_URL: baseURL,
  DEMO_MODE: "true",
  // Turns the AI briefing on. Not a real key: specs answer the generate request in the
  // browser, and anything that slipped through would fail authentication, costing nothing.
  ANTHROPIC_API_KEY: "e2e-placeholder-not-a-real-key",
  // Live boards need a real Ably key (a free one is fine). Without E2E_ABLY_API_KEY the app
  // runs with live collaboration off and e2e/live-boards.spec.ts skips itself.
  ...(process.env.E2E_ABLY_API_KEY ? { ABLY_API_KEY: process.env.E2E_ABLY_API_KEY } : {}),
};

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : [["list"]],
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "setup", testMatch: /auth\.setup\.ts/ },
    {
      name: "desktop",
      dependencies: ["setup"],
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
    },
    {
      // Lighthouse budgets (`pnpm lighthouse`): e2e/lighthouse.audit.ts. Not part of test:e2e.
      name: "lighthouse",
      dependencies: ["setup"],
      testMatch: /\.audit\.ts$/,
      use: { ...devices["Desktop Chrome"] },
    },
    {
      // README screenshots and demo GIF (`pnpm screenshots`): e2e/media.capture.ts.
      name: "media",
      dependencies: ["setup"],
      testMatch: /\.capture\.ts$/,
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "tablet",
      dependencies: ["setup"],
      use: { ...devices["Desktop Chrome"], viewport: { width: 820, height: 1180 } },
      grep: /@responsive/,
    },
  ],
  webServer: [
    {
      command: "pnpm db:local",
      env: { LOCAL_DB_PORT: String(DB_PORT) },
      port: DB_PORT,
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      command: process.env.PLAYWRIGHT_SKIP_BUILD
        ? `pnpm start -p ${APP_PORT}`
        : `pnpm build && pnpm start -p ${APP_PORT}`,
      env: appEnv,
      url: `${baseURL}/sign-in`,
      reuseExistingServer: !process.env.CI,
      timeout: 240_000,
    },
  ],
});
