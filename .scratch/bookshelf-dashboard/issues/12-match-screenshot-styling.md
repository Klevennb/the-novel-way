# 12 — Match the bookshelf styling to the supplied screenshot

**What to build:** Bring the completed bookshelf visually in line with the author's screenshot while retaining The Novel Way branding, the approved behavior, accessibility, and responsive layouts.

**Blocked by:** 06 — Search the bookshelf; 11 — Permanently remove eligible trashed books.

**Status:** ready-for-agent

**Completed:** 2026-12-21

- [x] Use the screenshot supplied in the design conversation as the visual reference. Its structure is a compact header with branding at left and a rounded search field centrally, followed by a My Novels heading and a small Import novel action aligned at the upper right of the content area.
- [x] Match the restrained pale background, white/pale upright cards, thin low-contrast borders, slight corner rounding, short color-accent strokes, dark serif book titles, and compact secondary metadata. Centralize reusable styling in existing design tokens.
- [x] Match the reference's hierarchy and proportions: generous outer margins, consistent card widths/heights and gaps, titles positioned within covers, and title/count/goal/date metadata beneath each card. Permit wrapping and longer titles without overlap or clipped controls.
- [x] Keep Start New Novel as the first same-sized cover tile with a centered plus and its label beneath. Keep the import action secondary, search usable, and card menus discoverable without competing with opening a book.
- [x] Match the reference's spacious multi-column desktop grid and let columns collapse naturally on narrower screens without horizontal scrolling or tiny interaction targets. Preserve the bookshelf concept without adding literal shelves, wood, or heavy 3D effects.
- [x] Integrate custom covers, missing-cover fallback, no-goal cards, empty/no-results states, and unavailable-entry messages consistently. Keep focus, loading, save/error, and Trash-related controls readable and operable.
- [x] Retain The Novel Way branding. Do not add the reference's Folio name or an app-wide settings system simply because its header includes a gear icon.
- [x] Inspect rendered desktop and narrow-screen views with representative titles and covers, compare them to the supplied reference, and record the visual checks. Verify keyboard navigation, focus visibility, contrast, zoom/reflow, and accessible card/menu controls.
- [x] Use suitable existing browser checks or stable visual assertions for meaningful layout regressions without brittle tests that merely mirror CSS values. Run formatter, lint, type checking, relevant UI tests, and production build.

## Comments

2026-12-21 (agent): Implemented on `bookshelf/screenshot-styling`. The author
asked that only the reference's styling be used, not its wording or exact
button set. The reference description, what was and wasn't adopted, and the
rendered captures are in `docs/design/bookshelf-reference.md`. The original
image could not be saved from the conversation; it belongs at
`docs/design/bookshelf-reference.png`.

Changes: a full-width compact header with a pill search field; quiet text
actions for Import novel and Trash; white 2:3 covers with hairline borders and a
short tone stroke in place of the bookmark ribbon; a caption title beneath each
cover (`aria-hidden`, so the link name is unchanged); a Start New Novel tile of
the same size with its label beneath; and a quieter top-right actions menu. New
tokens: `--ink`, `--background`, `--hairline`, `--radius-small`,
`--radius-pill`, `--page-width`, `--cover-cool`, `--cover-warm`. The Trash page
shares the header.

Visual and accessibility checks: rendered at 1280px (six columns) and 360px
(two columns, no horizontal scroll) with a long title, a custom cover and cards
without goals, and at 640px with text doubled (reflows). Text contrast: muted
metadata is 5.9:1 on the page and 6.3:1 on covers; titles are 13.9:1; accent
actions are 7.2:1. Borders and strokes are decorative and are not the only cue
for any control. Keyboard order (search, Import, Trash, Start New Novel, cards)
is unchanged and focus outlines remain. A new `bookshelf-layout.spec.ts`
asserts uniform upright tiles, titles kept inside their covers and clear of the
menus, 44px targets and no horizontal overflow, rather than CSS values.

The visible caption made three `getByText` title lookups ambiguous
(`novel-import.spec.ts`, `book-cover.spec.ts` ×2). They now find the card link by
its accessible name.

Verified: format, lint/boundaries, typecheck, 503 unit tests, production
build. In Chromium and Firefox: bookshelf, bookshelf-search, bookshelf-layout,
book-cover, book-trash, book-removal, multiple-books, novel-import and
release-accessibility specs (all pass after the locator fixes). In Chromium:
entry-views, offline-transfer, novel-transfer and release-journey (8 passed),
plus offline-cover and offline-trash against the production build (4 passed).
The full behavior profiles were not run. Contrast was computed from the token
values; no screen-reader pass was done.
