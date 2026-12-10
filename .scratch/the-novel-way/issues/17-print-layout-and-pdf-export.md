# 17: Generate and export the configured print layout

**What to build:** Configure a print layout and download a locally generated PDF whose immutable artifact also provides authoritative chapter page ranges.

**Blocked by:** 02: Validate shared PDF pagination; 11: Write formatted prose with personal writing settings; 13: Place and annotate manuscript pictures.

**Status:** ready-for-agent

**Completed:** 2026-12-10

- [x] Provide print-only dimensions, fonts, sizes, leading, margins, indentation, spacing, and picture widths. Start from the plan's recommended 6-by-9-inch layout and record justified adjustments without rewriting manuscript text.
- [x] Print every active chapter, including title-only chapters, on a new page; allow either left/right starts and never insert blank pages solely to force right-hand starts.
- [x] Generate from an immutable reader-facing projection keyed by all relevant manuscript, layout, font, and media inputs; private authoring material never reaches PDF text, metadata, or renderer input.
- [x] Produce one artifact with exact PDF bytes, page totals, chapter destinations/ranges, and front-matter count. Available pictures fit without distortion/clipping; omitted pictures retain captions and placeholders disappear.
- [x] Keep generation off the typing/save path using the validated adapter strategy; support progress, failure, cancellation/supersession, coalescing, and cleanup, with stale results unable to replace current artifacts.
- [x] Download the selected current artifact regardless of reader mode, or explicitly offer a labeled previous revision; never silently export stale text.
- [x] Verify actual PDF text, page ranges, rendered layouts, mixed scripts, fonts, long content, empty chapters, failure/stale races, and responsive typing during local generation in both browsers.
- [x] Run the formatter, lint, TypeScript checks, relevant automated tests and applicable browser journeys, and the production build; meet the project's coverage standards and update affected documentation. Extend available backup, JSON transfer, recovery, and offline checks for any newly persisted data or assets.

## Comments

Implemented as `/print.html` with the production print feature. The print
input narrows the book's manuscript projection to print-facing blocks
(omitted pictures become captions; notes, guidance, statuses, alt text and
placeholders cannot reach the worker) and adds the print-only layout and
exactly the used pictures. A SHA-256 key covers every input. The worker
returns an immutable artifact with the exact bytes, page total, front-matter
count and chapter ranges read from named destinations. A print service
coalesces requests for a second, supersedes and cancels running work, and
publishes only results for the current key. An earlier PDF is offered only
under its saved revision label. As agreed with the author, the layout lives
in a separate `print` store (database version 6) keyed by book ID, Noto Sans
was added beside Noto Serif, and artifacts stay in memory. Full backups carry
the layout as format 4 and transfers as format 3. The defaults follow the
plan's 6×9 layout. The phase-0 fixture's paragraph spacing gave way to a
1.5 em first-line indent with no spacing, as ADR 0016 records.

See `docs/adr/0016-print-layout-and-pdf-artifacts.md` and
`docs/reviews/ticket-17.md`.
