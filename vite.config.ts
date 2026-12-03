import { defineConfig } from "vitest/config";

export default defineConfig({
  worker: { format: "es" },
  test: {
    include: ["tests/unit/**/*.test.ts"],
    coverage: {
      provider: "v8",
      include: ["src/features/manuscript/**/*.ts"],
      reporter: ["text", "json"],
    },
  },
});
