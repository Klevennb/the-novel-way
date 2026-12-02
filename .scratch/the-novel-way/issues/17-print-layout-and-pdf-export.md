# 17: Generate and export the configured print layout

**What to build:** Configure a print layout and download a locally generated PDF whose immutable artifact also provides authoritative chapter page ranges.

**Blocked by:** 02: Validate shared PDF pagination; 11: Write formatted prose with personal writing settings; 13: Place and annotate manuscript pictures.

**Status:** ready-for-agent

- [ ] Provide print-only dimensions, fonts, sizes, leading, margins, indentation, spacing, and picture widths. Start from the plan's recommended 6-by-9-inch layout and record justified adjustments without rewriting manuscript text.
- [ ] Print every active chapter, including title-only chapters, on a new page; allow either left/right starts and never insert blank pages solely to force right-hand starts.
- [ ] Generate from an immutable reader-facing projection keyed by all relevant manuscript, layout, font, and media inputs; private authoring material never reaches PDF text, metadata, or renderer input.
- [ ] Produce one artifact with exact PDF bytes, page totals, chapter destinations/ranges, and front-matter count. Available pictures fit without distortion/clipping; omitted pictures retain captions and placeholders disappear.
- [ ] Keep generation off the typing/save path using the validated adapter strategy; support progress, failure, cancellation/supersession, coalescing, and cleanup, with stale results unable to replace current artifacts.
- [ ] Download the selected current artifact regardless of reader mode, or explicitly offer a labeled previous revision; never silently export stale text.
- [ ] Verify actual PDF text, page ranges, rendered layouts, mixed scripts, fonts, long content, empty chapters, failure/stale races, and responsive typing during local generation in both browsers.
- [ ] Run the formatter, lint, TypeScript checks, relevant automated tests and applicable browser journeys, and the production build; meet the project's coverage standards and update affected documentation. Extend available backup, JSON transfer, recovery, and offline checks for any newly persisted data or assets.
