# 18: Include optional front matter

**What to build:** Optionally precede the manuscript with a title page and generated table of contents while keeping printed page numbers and chapter destinations consistent.

**Blocked by:** 17: Generate and export the configured print layout.

**Status:** ready-for-agent

**Completed:** 2026-12-10

- [x] Independently enable a title page and generated contents; changing either invalidates the print artifact and does not alter manuscript text.
- [x] Generate contents entries from chapter metadata and destinations; support long chapter titles and contents spanning multiple pages.
- [x] Regenerate with reserved page-number space and bounded retries, validate stable page destinations/numbers, and show an actionable print error when convergence fails.
- [x] Use continuous physical page indices across front matter and chapters, omit the printed numeral on the title page, and avoid a separate Roman-numeral scheme.
- [x] Ensure front-matter pages plus chapter page counts equal the PDF total, and preserve fresh-page chapter starts without forced right-hand blank pages.
- [x] Test all four front-matter combinations, long/multi-page contents, links, numbering, totals, non-convergence, and private-data exclusion using actual PDFs.
- [x] Run the formatter, lint, TypeScript checks, relevant automated tests and applicable browser journeys, and the production build; meet the project's coverage standards and update affected documentation. Extend available backup, JSON transfer, recovery, and offline checks for any newly persisted data or assets.

## Comments

The print layout gains `frontMatter: { titlePage, contents }`, chosen under
"Front matter" on the print page. Both default to off, and a layout stored
before this ticket reads as none, so no store, backup or transfer format
changed. The title page shows no numeral; all other pages carry their
physical index. The contents is generated from the print manuscript, links
each chapter's destination, and prints numbers in a reserved 3.5 em column.
Digits therefore never change the layout, and the numbers settle in two
passes. `settlePages` accepts a layout only when the printed numbers equal
the measured destinations, within three passes. Otherwise it stops with an
actionable `ContentsNotSettledError`. `checkFrontMatter` validates the
settled page count.

See `docs/adr/0017-optional-front-matter.md` and
`docs/reviews/ticket-18.md`.
