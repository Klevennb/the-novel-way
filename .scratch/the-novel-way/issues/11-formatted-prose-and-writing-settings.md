# 11: Write formatted prose with personal writing settings

**What to build:** Write semantic rich text, paste supported formatting, undo changes, and personalize the writing surface without altering the manuscript's meaning.

**Blocked by:** 04: Write, save, and reopen a first chapter.

**Status:** ready-for-agent

- [ ] Support paragraphs, headings, bold, italic, quotations, scene breaks, and undo/redo using the validated editor adapter and stable canonical block identities.
- [ ] Validate pasted rich content, warn about unsupported content, and offer plain text without silently removing existing manuscript content.
- [ ] Provide writing font, size, line-height, margins, indentation, and paragraph-spacing preferences separately from scrolling-reader and print preferences.
- [ ] Formatting and writing-preference changes preserve exact text and contribute no word growth; text edits, paste, undo, and redo commit dated activity consistently.
- [ ] Preserve the draft after editor/persistence failures, and provide keyboard-accessible formatting controls with meaningful states.
- [ ] Test canonical round trips, paste validation, undo/redo, typography independence, save/reopen fidelity, and protection of unknown document elements.
- [ ] Run the formatter, lint, TypeScript checks, relevant automated tests and applicable browser journeys, and the production build; meet the project's coverage standards and update affected documentation. Extend available backup, JSON transfer, recovery, and offline checks for any newly persisted data or assets.
