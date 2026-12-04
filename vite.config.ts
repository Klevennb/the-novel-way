import { defineConfig } from "vitest/config";

export default defineConfig({
  build: {
    rollupOptions: {
      input: { experiments: "index.html", writing: "writing.html" },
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
