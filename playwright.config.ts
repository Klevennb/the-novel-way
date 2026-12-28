import { defineConfig, devices } from "@playwright/test";

const profile = process.env.BROWSER_TEST_PROFILE ?? "release";
if (
  !["behavior", "coverage", "stress", "release", "offline", "smoke"].includes(
    profile,
  )
)
  throw new Error(`Unknown browser test profile: ${profile}`);
const offline = profile === "offline";
const SHARING_SERVICE_PORT = 8788;
const SHARING_APP = "http://127.0.0.1:4174";
const outputDir = `test-results/${profile}`;
function selectionFor(profile: string) {
  if (profile === "smoke") return { grep: /@smoke\b/ };
  if (profile === "behavior") return { grepInvert: /@(?:release|stress)\b/ };
  if (profile === "coverage") return { grepInvert: /@stress\b/ };
  if (profile === "stress") return { grep: /@stress\b/ };
  return {};
}

export default defineConfig({
  testDir: "./tests/browser",
  timeout: 120_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  maxFailures: profile === "smoke" ? 1 : 0,
  globalTimeout: profile === "smoke" ? 120_000 : undefined,
  ...selectionFor(profile),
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
  webServer: [
    {
      env: { BROWSER_TEST_SERVER: "1" },
      command: offline
        ? "npm run preview -- --port 4173 --strictPort"
        : "npm run dev -- --port 4173 --strictPort",
      url: "http://127.0.0.1:4173",
      reuseExistingServer: !process.env.CI && !offline,
    },
    // Sharing journeys use a local sharing service and an app given its
    // address. Every other journey uses the app above, which has none.
    ...(offline
      ? []
      : [
          {
            command: `node service/dev.mjs --port ${SHARING_SERVICE_PORT} --persist-to .wrangler/sharing-e2e --origins ${SHARING_APP} --test-clock`,
            url: `http://127.0.0.1:${SHARING_SERVICE_PORT}/v1/installation`,
            reuseExistingServer: !process.env.CI,
            timeout: 120_000,
          },
          {
            env: {
              BROWSER_TEST_SERVER: "1",
              VITE_SHARING_SERVICE_URL: `http://127.0.0.1:${SHARING_SERVICE_PORT}/`,
              VITE_CACHE_DIR: "node_modules/.vite-sharing",
            },
            // A separate cache makes the second server safe alongside the first.
            command: "npm run dev -- --port 4174 --strictPort --bypass-lock",
            url: SHARING_APP,
            reuseExistingServer: !process.env.CI,
          },
        ]),
  ],
});
