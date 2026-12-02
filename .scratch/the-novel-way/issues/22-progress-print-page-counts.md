# 22: See print page counts in progress

**What to build:** See chapter and manuscript print page counts alongside writing progress, with clear indication when a layout calculation is pending, stale, or failed.

**Blocked by:** 18: Include optional front matter; 20: Inspect daily and chapter writing progress.

**Status:** ready-for-agent

- [ ] Read chapter ranges, front-matter pages, and total pages from the shared print artifact rather than a word-count estimate or second pagination engine.
- [ ] Display Calculating before the first artifact, actionable error states on failure, and explicitly out-of-date last-known counts after manuscript, font, picture, or print-preference changes.
- [ ] Use estimated-print-page wording until matching output is available; the artifact's front matter plus chapter counts must equal its total.
- [ ] Provide access to print layout settings from progress without coupling progress to print internals or changing manuscript content.
- [ ] Keep word counts, goals, and writing usable during print generation/failure; late artifacts for older inputs cannot update current counts.
- [ ] Test all front-matter combinations, title-only chapters, layout/picture changes, omitted pictures, and stale/error/current transitions against actual PDF totals.
- [ ] Run the formatter, lint, TypeScript checks, relevant automated tests and applicable browser journeys, and the production build; meet the project's coverage standards and update affected documentation. Extend available backup, JSON transfer, recovery, and offline checks for any newly persisted data or assets.
