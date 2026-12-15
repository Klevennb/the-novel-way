import { defineConfig, devices } from "@playwright/test";

const profile = process.env.BROWSER_TEST_PROFILE ?? "release";
if (!["behavior", "coverage", "stress", "release", "offline"].includes(profile))
  throw new Error(`Unknown browser test profile: ${profile}`);
const offline = profile === "offline";
const outputDir = `test-results/${profile}`;
const selection =
  profile === "behavior"
    ? { grepInvert: /@(?:release|stress)\b/ }
    : profile === "coverage"
      ? { grepInvert: /@stress\b/ }
      : profile === "stress"
        ? { grep: /@stress\b/ }
        : {};

export default defineConfig({
  testDir: "./tests/browser",
  timeout: 120_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  ...selection,
  testMatch: offline ? "**/offline*.spec.ts" : "**/*.spec.ts",
  testIgnore: offline ? [] : ["**/offline*.spec.ts"],
  outputDir,
  reporter: [
    ["list"],
    [
      "json",
      {
        outputFile:
          profile === "release" || offline
            ? "test-results/results.json"
            : `${outputDir}/results.json`,
      },
    ],
  ],
  use: {
    baseURL: "http://127.0.0.1:4173",
    trace: "off",
    screenshot: "only-on-failure",
    actionTimeout: 10_000,
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
    ...(profile === "coverage"
      ? []
      : [
          {
            name: "firefox",
            testIgnore: [
              "**/chromium/**",
              ...(offline ? [] : ["**/offline*.spec.ts"]),
            ],
            use: { ...devices["Desktop Firefox"] },
          },
        ]),
  ],
  webServer: {
    command: offline
      ? "npm run preview -- --port 4173 --strictPort"
      : "npm run dev -- --port 4173 --strictPort",
    url: "http://127.0.0.1:4173",
    reuseExistingServer: !process.env.CI && !offline,
  },
});
