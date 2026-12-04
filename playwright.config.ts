import { defineConfig, devices } from "@playwright/test";

const developmentOnly =
  process.env.EXPERIMENT_PRODUCTION === "1" ? [] : ["**/offline*.spec.ts"];

export default defineConfig({
  testDir: "./tests/browser",
  timeout: 120_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"], ["json", { outputFile: "test-results/results.json" }]],
  use: {
    baseURL: "http://127.0.0.1:4173",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    actionTimeout: 10_000,
  },
  projects: [
    {
      name: "chromium",
      testIgnore: developmentOnly,
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "firefox",
      testIgnore: [...developmentOnly, "**/chromium/**"],
      use: { ...devices["Desktop Firefox"] },
    },
  ],
  webServer: {
    command:
      process.env.EXPERIMENT_PRODUCTION === "1"
        ? "npm run preview -- --port 4173 --strictPort"
        : "npm run dev -- --port 4173 --strictPort",
    url: "http://127.0.0.1:4173",
    reuseExistingServer:
      !process.env.CI && process.env.EXPERIMENT_PRODUCTION !== "1",
  },
});
