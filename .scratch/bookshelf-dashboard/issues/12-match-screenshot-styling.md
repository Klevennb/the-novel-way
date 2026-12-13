# 12 — Match the bookshelf styling to the supplied screenshot

**What to build:** Bring the completed bookshelf visually in line with the author's screenshot while retaining The Novel Way branding, the approved behavior, accessibility, and responsive layouts.

**Blocked by:** 06 — Search the bookshelf; 11 — Permanently remove eligible trashed books.

**Status:** ready-for-agent

- [ ] Use the screenshot supplied in the design conversation as the visual reference. Its structure is a compact header with branding at left and a rounded search field centrally, followed by a My Novels heading and a small Import novel action aligned at the upper right of the content area.
- [ ] Match the restrained pale background, white/pale upright cards, thin low-contrast borders, slight corner rounding, short color-accent strokes, dark serif book titles, and compact secondary metadata. Centralize reusable styling in existing design tokens.
- [ ] Match the reference's hierarchy and proportions: generous outer margins, consistent card widths/heights and gaps, titles positioned within covers, and title/count/goal/date metadata beneath each card. Permit wrapping and longer titles without overlap or clipped controls.
- [ ] Keep Start New Novel as the first same-sized cover tile with a centered plus and its label beneath. Keep the import action secondary, search usable, and card menus discoverable without competing with opening a book.
- [ ] Match the reference's spacious multi-column desktop grid and let columns collapse naturally on narrower screens without horizontal scrolling or tiny interaction targets. Preserve the bookshelf concept without adding literal shelves, wood, or heavy 3D effects.
- [ ] Integrate custom covers, missing-cover fallback, no-goal cards, empty/no-results states, and unavailable-entry messages consistently. Keep focus, loading, save/error, and Trash-related controls readable and operable.
- [ ] Retain The Novel Way branding. Do not add the reference's Folio name or an app-wide settings system simply because its header includes a gear icon.
- [ ] Inspect rendered desktop and narrow-screen views with representative titles and covers, compare them to the supplied reference, and record the visual checks. Verify keyboard navigation, focus visibility, contrast, zoom/reflow, and accessible card/menu controls.
- [ ] Use suitable existing browser checks or stable visual assertions for meaningful layout regressions without brittle tests that merely mirror CSS values. Run formatter, lint, type checking, relevant UI tests, and production build.
