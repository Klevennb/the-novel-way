import { defineConfig } from "vitest/config";
import { offlineBuild } from "./scripts/offline-build.js";

export default defineConfig({
  // A live reload can interrupt a test transaction or give a test's dynamic
  // import a different module instance from the one the page is using.
  server:
    process.env.BROWSER_TEST_SERVER === "1" ? { hmr: false, watch: null } : {},
  // The sharing journeys run a second dev server; it keeps its own cache.
  cacheDir: process.env.VITE_CACHE_DIR ?? "node_modules/.vite",
  plugins: [offlineBuild()],
  build: {
    rollupOptions: {
      input: {
        bookshelf: "index.html",
        experiments: "experiments.html",
        writing: "writing.html",
        setup: "setup.html",
        trash: "trash.html",
        reader: "reader.html",
        print: "print.html",
        progress: "progress.html",
        betaReading: "beta-reading.html",
        betaReader: "beta-reader.html",
      },
    },
  },
  worker: { format: "es" },
  test: {
    include: ["tests/unit/**/*.test.{ts,mjs}"],
    // Bound local memory use independently of the machine's CPU count.
    maxWorkers: 2,
    coverage: {
      provider: "v8",
      processingConcurrency: 2,
      include: ["src/**/*.ts", "src/**/*.tsx"],
      exclude: [
        "src/features/print/renderer.worker.ts",
        "src/features/print/render-book.tsx",
        "src/features/print/fonts.ts",
        "src/**/index.ts",
        "src/features/manuscript/content.ts",
      ],
      reporter: ["text", "json"],
    },
  },
});
