import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "tests/**/*.test.ts"],
    setupFiles: ["tests/setup.ts"],
    // Integration tests start their own in-memory MongoDB; give the first download room.
    hookTimeout: 120_000,
    testTimeout: 20_000,
    coverage: {
      provider: "v8",
      include: ["src/lib/**", "src/proxy.ts", "src/models/**"],
      exclude: ["src/lib/seed/**", "**/*.test.ts"],
      reporter: ["text-summary", "html", "lcov"],
    },
  },
});
