import { defineConfig } from "vitest/config";

/**
 * The sharing service under Miniflare. Each file starts its own local Worker
 * with fresh D1 state; files run one at a time to bound Miniflare's memory.
 */
export default defineConfig({
  test: {
    root: ".",
    include: ["service/tests/**/*.test.ts"],
    fileParallelism: false,
    testTimeout: 60_000,
    hookTimeout: 120_000,
  },
});
