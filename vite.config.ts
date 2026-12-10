import { defineConfig } from "vitest/config";
import { offlineBuild } from "./scripts/offline-build.js";

export default defineConfig({
  plugins: [offlineBuild()],
  build: {
    rollupOptions: {
      input: {
        experiments: "index.html",
        writing: "writing.html",
        reader: "reader.html",
        print: "print.html",
        progress: "progress.html",
      },
    },
  },
  worker: { format: "es" },
  test: {
    include: ["tests/unit/**/*.test.ts"],
    coverage: {
      provider: "v8",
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
