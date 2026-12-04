import { defineConfig, devices } from "@playwright/test"

/**
 * End-to-end tests run against a real Supabase (local stack via `npx supabase start`)
 * and the production build (`npm run build && npm start`).
 * global-setup resets the database to the seed before each run.
 */
export default defineConfig({
  testDir: "./tests",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"]],
  globalSetup: "./tests/global-setup.ts",
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    trace: "off",
    timezoneId: "Europe/London",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : { command: "npm start", url: "http://localhost:3000/login", reuseExistingServer: true, timeout: 120_000 },
})
