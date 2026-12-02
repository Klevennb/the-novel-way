# 19: Read fixed pages and switch reading modes

**What to build:** Read the exact exported pages inside the app and move between fixed-page and scrolling reading without losing the nearest meaningful place.

**Blocked by:** 16: Read responsive scrolling chapters; 17: Generate and export the configured print layout.

**Status:** ready-for-agent

- [ ] Display the same immutable PDF bytes used for download, with text and annotation layers, chapter destinations, keyboard page controls, and accessible reading navigation.
- [ ] Provide fit-width and zoom on desktop and mobile without reflowing pages or changing page breaks; semantic scrolling remains available.
- [ ] Store semantic reading position plus artifact key/page index; switching modes or regenerating layout locates the nearest surviving content instead of trusting an obsolete page number.
- [ ] Show generation/loading/failure states and keep scrolling reading and writing available when pagination fails.
- [ ] Preserve any enabled front matter and shared numbering when that capability is present; verify reader page totals and exported artifact identity.
- [ ] Test mode switches, chapter navigation, deleted-content fallback, changed typography/images, mobile widths, offline viewer assets, keyboard/text selection, and viewer cleanup.
- [ ] Run the formatter, lint, TypeScript checks, relevant automated tests and applicable browser journeys, and the production build; meet the project's coverage standards and update affected documentation. Extend available backup, JSON transfer, recovery, and offline checks for any newly persisted data or assets.
