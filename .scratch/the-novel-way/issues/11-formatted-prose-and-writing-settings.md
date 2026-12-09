# 11: Write formatted prose with personal writing settings

**What to build:** Write semantic rich text, paste supported formatting, undo changes, and personalize the writing surface without altering the manuscript's meaning.

**Blocked by:** 04: Write, save, and reopen a first chapter.

**Status:** ready-for-agent

**Completed:** 2026-12-09

- [x] Support paragraphs, headings, bold, italic, quotations, scene breaks, and undo/redo using the validated editor adapter and stable canonical block identities.
- [x] Validate pasted rich content, warn about unsupported content, and offer plain text without silently removing existing manuscript content.
- [x] Provide writing font, size, line-height, margins, indentation, and paragraph-spacing preferences separately from scrolling-reader and print preferences.
- [x] Formatting and writing-preference changes preserve exact text and contribute no word growth; text edits, paste, undo, and redo commit dated activity consistently.
- [x] Preserve the draft after editor/persistence failures, and provide keyboard-accessible formatting controls with meaningful states.
- [x] Test canonical round trips, paste validation, undo/redo, typography independence, save/reopen fidelity, and protection of unknown document elements.
- [x] Run the formatter, lint, TypeScript checks, relevant automated tests and applicable browser journeys, and the production build; meet the project's coverage standards and update affected documentation. Extend available backup, JSON transfer, recovery, and offline checks for any newly persisted data or assets.

## Comments

Implemented formatted writing through the validated ProseMirror adapter, paste admission with an explicit plain-text choice, and writing-only preferences in book schema 5. Completion review found and fixed two retry defects that could replace or silently drop a rejected draft; retry now refuses when the draft's base, editing control or conflict state changed, and successful retries autosave. Final verification: 77 unit tests, 180 Chromium/Firefox development checks, 20 production offline checks, combined coverage gate, formatter, lint, strict TypeScript and production build passed. See `docs/reviews/ticket-11.md` for the two-axis review, evidence and accepted limitations.
