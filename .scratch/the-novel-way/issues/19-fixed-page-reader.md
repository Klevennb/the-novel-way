# 19: Read fixed pages and switch reading modes

**What to build:** Read the exact exported pages inside the app and move between fixed-page and scrolling reading without losing the nearest meaningful place.

**Blocked by:** 16: Read responsive scrolling chapters; 17: Generate and export the configured print layout.

**Status:** ready-for-agent

**Completed:** 2026-12-10

- [x] Display the same immutable PDF bytes used for download, with text and annotation layers, chapter destinations, keyboard page controls, and accessible reading navigation.
- [x] Provide fit-width and zoom on desktop and mobile without reflowing pages or changing page breaks; semantic scrolling remains available.
- [x] Store semantic reading position plus artifact key/page index; switching modes or regenerating layout locates the nearest surviving content instead of trusting an obsolete page number.
- [x] Show generation/loading/failure states and keep scrolling reading and writing available when pagination fails.
- [x] Preserve any enabled front matter and shared numbering when that capability is present; verify reader page totals and exported artifact identity.
- [x] Test mode switches, chapter navigation, deleted-content fallback, changed typography/images, mobile widths, offline viewer assets, keyboard/text selection, and viewer cleanup.
- [x] Run the formatter, lint, TypeScript checks, relevant automated tests and applicable browser journeys, and the production build; meet the project's coverage standards and update affected documentation. Extend available backup, JSON transfer, recovery, and offline checks for any newly persisted data or assets.


## Comments

Implemented on the reader route using the current print artifact and PDF.js.
The same bytes supply the viewer and download. Semantic chapter/block
positions remain authoritative across new artifacts; the optional keyed page
hint is included in reading-state backups and transfers. Renderer version 3
uses namespaced chapter/block destinations so valid repeated block IDs cannot
collide. The viewer supports fit width, zoom, contents links, keyboard controls
and text selection, with cancellable parsing/mounting and worker cleanup.

Verification: 260 unit tests; 16 final focused Chromium journeys; 3 production
offline checks; build, TypeScript, lint, boundaries and changed-file formatting.
Combined line coverage is 94.45% overall and 94.17% for critical code. The full
Chromium run had 154 passes and five failures; two pass in the final focused
run after the responsive-header fix, while three cross-browser checks remain
blocked by Firefox crashing before page creation. Firefox fixed-reader retry
also crashes before loading the app. Repository-wide format checking reports
67 unchanged files; changed files are clean.

See `docs/adr/0018-fixed-page-reader.md` for block-level fallback precision and
`docs/reviews/ticket-19.md` for review findings, fixes and validation limits.
