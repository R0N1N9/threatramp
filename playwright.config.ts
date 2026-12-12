import { defineConfig, devices } from "@playwright/test";

/**
 * One end-to-end run of Scenario 1 in mock mode against a throwaway database.
 * First time only: `npx playwright install chromium`.
 * To use an existing Chrome instead, set PW_CHROMIUM_PATH to its executable.
 */
const PORT = 3100;

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 120_000,
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    launchOptions: process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {},
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } }],
  webServer: {
    command: `node tests/e2e/reset-db.mjs && npx next dev --port ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: { DATABASE_URL: "file:./data/e2e.db", MOCK_LLM: "true", NEXT_DIST_DIR: ".next-e2e" },
  },
});
