import js from "@eslint/js";
import ts from "typescript-eslint";
import globals from "globals";

export default ts.config(
  {
    ignores: [
      "node_modules/**",
      "dist/**",
      "coverage/**",
      "reference/**",
      "test-results/**",
      "playwright-report/**",
      // Wrangler's local bundles and state, from the pilot and the service.
      "**/.wrangler/**",
      // Per-machine Claude Code skills and agents, such as Impeccable.
      ".claude/**",
    ],
  },
  js.configs.recommended,
  ...ts.configs.recommended,
  { languageOptions: { globals: { ...globals.browser, ...globals.node } } },
  {
    files: ["**/*.ts", "**/*.tsx"],
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-non-null-assertion": "error",
    },
  },
  {
    files: ["src/**/*.ts", "src/**/*.tsx"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: [
                "**/features/*/*",
                // A feature's light public contract, as check-boundaries allows.
                "!**/features/*/content",
                "../manuscript/*",
                "../book/*",
                "../print/*",
                "!../print/content",
                "../reader/*",
                "../*/domain/*",
              ],
              allowTypeImports: false,
              message: "Import a feature's public contract.",
            },
          ],
          paths: [],
        },
      ],
    },
  },
  {
    files: [
      "src/features/book/writing-book.ts",
      "src/features/book/writing-goal.ts",
      "src/features/book/writing-preferences.ts",
      "src/features/book/chapter-commands.ts",
      "src/features/book/chapter-comparison.ts",
      "src/features/book/writing-transition.ts",
      "src/features/book/onboarding.ts",
      "src/features/book/starting-templates.ts",
      "src/features/book/writing-validation.ts",
      "src/features/book/writing-session.ts",
      "src/features/book/writing-control.ts",
      "src/features/book/editing-workspace.ts",
      "src/features/recovery/backup-model.ts",
      "src/features/recovery/backup-codec.ts",
      "src/features/recovery/backup-archive.ts",
      "src/features/recovery/book-transfer.ts",
      "src/features/recovery/transfer-codec.ts",
      "src/features/book/chapter-recovery.ts",
      "src/features/book/trash-retention.ts",
      "src/features/brainstorming/trash-expiry.ts",
      "src/features/book/citation-change.ts",
      "src/features/citations/citation.ts",
      "src/features/citations/citation-commands.ts",
      "src/features/recovery/restore-points.ts",
      "src/features/recovery/backup-reminder.ts",
      "src/features/recovery/storage-cleanup.ts",
      "src/features/recovery/checkpoint-scheduler.ts",
      "src/features/manuscript/word-count.ts",
      "src/features/notes/chapter-notes.ts",
      "src/features/notes/passage-notes.ts",
      "src/features/manuscript/notes.ts",
      "src/features/manuscript/passage-text.ts",
      "src/features/media/image-format.ts",
      "src/features/media/asset.ts",
      "src/features/progress/progress-summary.ts",
      "src/features/progress/print-pages.ts",
      "src/features/reader/reading-state.ts",
      "src/features/reader/reader-content.ts",
      "src/features/reader/reading-position.ts",
      "src/features/reader/fixed-page-position.ts",
      "src/features/print/print-destinations.ts",
      "src/features/reader/reading-session.ts",
      "src/features/print/artifact.ts",
      "src/features/print/print-content.ts",
      "src/features/print/print-input.ts",
      "src/features/print/print-layout.ts",
      "src/features/print/print-service.ts",
      "src/features/print/print-workspace.ts",
      "src/features/beta-reading/round-selection.ts",
      "src/features/beta-reading/prepared-round.ts",
    ],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: [
                "react",
                "react/*",
                "dexie",
                "prosemirror-*",
                "**/platform/**",
                "**/app/**",
                "./writing-view",
              ],
              message:
                "Domain and application logic must stay independent of UI and platform adapters.",
            },
          ],
        },
      ],
    },
  },
  {
    files: [
      "src/**/*view.ts",
      "src/features/book/writing-dialogs.ts",
      "src/shared/**/*.ts",
    ],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["dexie", "**/platform/**"],
              message: "UI uses injected persistence and file ports.",
            },
          ],
        },
      ],
    },
  },
);
