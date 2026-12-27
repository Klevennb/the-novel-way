import { defineConfig } from "vitest/config";

/**
 * The pilot harness: journeys against a local Miniflare Worker, or against the
 * deployment when PILOT_URL is set. Files run one at a time, because the
 * remote exhaustion run depends on order and shares daily allowances.
 */
export default defineConfig({
  test: {
    root: ".",
    include: ["experiments/beta-pilot/run/**/*.test.ts"],
    fileParallelism: false,
    testTimeout: 120_000,
    hookTimeout: 120_000,
  },
});
