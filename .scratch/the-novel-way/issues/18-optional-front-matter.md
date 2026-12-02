# 18: Include optional front matter

**What to build:** Optionally precede the manuscript with a title page and generated table of contents while keeping printed page numbers and chapter destinations consistent.

**Blocked by:** 17: Generate and export the configured print layout.

**Status:** ready-for-agent

- [ ] Independently enable a title page and generated contents; changing either invalidates the print artifact and does not alter manuscript text.
- [ ] Generate contents entries from chapter metadata and destinations; support long chapter titles and contents spanning multiple pages.
- [ ] Regenerate with reserved page-number space and bounded retries, validate stable page destinations/numbers, and show an actionable print error when convergence fails.
- [ ] Use continuous physical page indices across front matter and chapters, omit the printed numeral on the title page, and avoid a separate Roman-numeral scheme.
- [ ] Ensure front-matter pages plus chapter page counts equal the PDF total, and preserve fresh-page chapter starts without forced right-hand blank pages.
- [ ] Test all four front-matter combinations, long/multi-page contents, links, numbering, totals, non-convergence, and private-data exclusion using actual PDFs.
- [ ] Run the formatter, lint, TypeScript checks, relevant automated tests and applicable browser journeys, and the production build; meet the project's coverage standards and update affected documentation. Extend available backup, JSON transfer, recovery, and offline checks for any newly persisted data or assets.
