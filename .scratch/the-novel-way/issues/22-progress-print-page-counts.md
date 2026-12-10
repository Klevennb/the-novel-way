# 22: See print page counts in progress

**What to build:** See chapter and manuscript print page counts alongside writing progress, with clear indication when a layout calculation is pending, stale, or failed.

**Blocked by:** 18: Include optional front matter; 20: Inspect daily and chapter writing progress.

**Status:** ready-for-agent

**Completed:** 2026-12-10

- [x] Read chapter ranges, front-matter pages, and total pages from the shared print artifact rather than a word-count estimate or second pagination engine.
- [x] Display Calculating before the first artifact, actionable error states on failure, and explicitly out-of-date last-known counts after manuscript, font, picture, or print-preference changes.
- [x] Use estimated-print-page wording until matching output is available; the artifact's front matter plus chapter counts must equal its total.
- [x] Provide access to print layout settings from progress without coupling progress to print internals or changing manuscript content.
- [x] Keep word counts, goals, and writing usable during print generation/failure; late artifacts for older inputs cannot update current counts.
- [x] Test all front-matter combinations, title-only chapters, layout/picture changes, omitted pictures, and stale/error/current transitions against actual PDF totals.
- [x] Run the formatter, lint, TypeScript checks, relevant automated tests and applicable browser journeys, and the production build; meet the project's coverage standards and update affected documentation. Extend available backup, JSON transfer, recovery, and offline checks for any newly persisted data or assets.


## Comments

The progress page now has an "Estimated print pages" section. It reads chapter
ranges, front-matter pages and the total from the shared print artifact
(`PrintService` + worker renderer), loaded lazily so word counts never wait on
PDF code. The section shows Calculating before the first PDF, current counts
("Print pages") only when the artifact matches the shown saved revision, and
last-known counts explicitly labeled out of date after book, font, picture or
layout changes. Failures give actionable alerts, with Retry only where it can
help. The section links to print layout settings. Nothing new is persisted.

Verification: unit tests (incl. late superseded artifacts), 5 new browser
tests comparing counts to actual downloaded PDFs for all front-matter
combinations, offline progress/print journeys in both browsers, full browser
suite 349 passed / 1 intermittent Firefox fixed-reader failure (untouched
code, passes on rerun), merged coverage gate, TypeScript, lint, boundaries and
build pass. See `docs/adr/0020-progress-print-page-counts.md` and
`docs/reviews/ticket-22.md`.
