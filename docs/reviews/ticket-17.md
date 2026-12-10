# Ticket 17 review

Reviewed December 10, 2026 against `002e8a2`. Originating spec:
`.scratch/the-novel-way/issues/17-print-layout-and-pdf-export.md`. Decision:
[ADR 0016](../adr/0016-print-layout-and-pdf-artifacts.md).

## Decisions taken with the author

- The print layout lives in a separate `print` store (database version 6),
  keyed by book ID, rather than in the book. A layout change would otherwise
  be a book revision needing editing control. Full backups carry it as
  `print.json` (format 4) and transfers as optional `print` (format 3).
- Printing is a new page, `/print.html`, linked from the writing page. The
  writing and reader pages bundle no PDF code.
- `@fontsource/noto-sans` 5.3.1 (SIL OFL, same project and subsets as the
  existing Noto Serif) is added so the layout offers a serif and a sans
  font. `public/fonts/OFL.txt` now names both.
- PDF artifacts are kept in memory only. They are derived data and are made
  again when the page opens.

## Defects found and fixed during implementation

**P1 - The first-line indent was not printed.** The renderer set
`textIndent` on the paragraph, but React-PDF reads it from the first nested
text run, so every paragraph started flush. It was visible only in rendered
pages, not in extracted text. The indent is now applied to the first run.
`print-export.spec.ts` measures the x position of first lines.

**P2 - Try again regenerated a current PDF.** After a successful run, Try
again started a new generation and briefly withdrew the current download.
Retry now does nothing while a generation is running or the current PDF is
ready.

**P2 - A current PDF named an old revision.** A save that changed only
private material (a note, a status) produced the same key at a newer
revision, but the status still said the PDF was made from the older
revision. The service now relabels the published artifact with the newer
source when the key is unchanged, since its bytes would be identical.

**P2 - The font select's accessible name included all its options.** The
labels wrapped the controls. Every control now has an explicit
`<label for>`.

**P3 - The print page loaded the PDF viewer's 230 KB stylesheet.** Only the
experiments page shows PDF pages, so the stylesheet moved there.

**P3 - Full text extraction slowed every generation.** Inspecting text and
links of a finished PDF took as long as rendering on large books. The app
now reads only destinations. Tests and the experiments page opt in with
`diagnostics: true`.

## Deliberate behavior changes

- Database version 6 (additive `print` store). Backup format 4 when a layout
  is stored; packages without one keep format 3 or 2. JSON transfer format 3
  is always written. The transfer tests now expect format 3 and treat 4 as
  newer.
- `src/features/print/model.ts` (the phase-0 input) is replaced by
  `print-content`, `print-input` and `print-layout`. The phase-0 browser
  specs and the experiments page now build inputs through them and use the
  layout instead of fixed typography. The experiments fixture keeps its old
  look (no indent, 0.8 em spacing, title page and contents).
- The unsupported-character error now names the code point and the fix:
  "The print fonts cannot draw U+XXXX (“c”), so no PDF was made. Replace
  that character to print the book."
- The writing page header gains a "Print and PDF" link after "Read book".

## Verification

- Unit (Vitest):
  - `print-layout.test.ts`: recommended defaults, bounds and unknown
    fields, footer inside the bottom margin for every trim, picture sizing
    without distortion or overflow, stored/default/unreadable layout.
  - `print-content.test.ts`: chapter order and reader-facing blocks; privacy
    across notes, alt text, guidance, planning, statuses and trash; omitted
    picture captions; title-only and untitled chapters and an empty
    manuscript; the book left unchanged; exactly the used pictures at the
    boundary; a key that changes with every PDF input and only those; font
    versions matching `package.json`; chapter range rules.
  - `print-service.test.ts`: publishing with source, supersession, stale and
    mismatched results, the labeled earlier PDF, coalescing, repeated
    requests, cancel and retry, failure and unavailable messages.
  - `print-workspace.test.ts`: no book, unreadable book and no chapters;
    missing pictures; one request per revision and layout; overlapping
    refreshes; per-book and unreadable layouts; layout saves that never touch
    the book.
  - `print-backup.test.ts`: format 4 with and without reading state, older
    formats without a layout, format/entry mismatches, transfer format 3,
    and import staging.
- Browser (Chromium and Firefox):
  - `print-export.spec.ts`: the downloaded bytes equal the current
    artifact; text, chapter order and ranges read back from those bytes;
    every chapter including title-only ones starts a page with no blank
    pages; first-line indents measured; pictures placed within the text
    block at their aspect ratio; privacy over text and metadata; empty
    states; page links.
  - `print-settings.spec.ts`: a layout change makes a new PDF with the new
    page size and font without changing the book, and is remembered;
    invalid values are refused; unreadable stored layout.
  - `print-races.spec.ts`: a book saved in another tab while generating is
    never exported as stale text, and the earlier PDF is labeled; cancel
    and retry; typing and saving stay responsive during generation compared
    with a baseline without it.
  - `print-recovery.spec.ts`: backups and transfers restored into fresh
    databases keep the layout; a missing picture file stops printing with
    its message; the page at 360 and 1024 px.
  - `offline-print.spec.ts` (production build): the prepared print page
    makes and downloads a PDF offline with the bundled fonts.
  - The phase-0 print specs (mixed scripts, unsupported glyphs, damaged and
    changed picture bytes, long chapters, regression and stress books) run
    through the production input path.
- Full suite after the final code change: unit 240 passed; browser 300
  passed (Chromium and Firefox); offline (production build) 28 passed;
  merged coverage 94.2% lines and 88.0% branches overall, 92.6% lines for
  the print feature; critical editor/persistence code 94.2% lines, 89.4%
  branches. The run before it had one Firefox failure: a 44 px control
  measured 43.99997 px through Playwright's `boundingBox()`, a Firefox
  sub-pixel rounding effect. The target check now allows 0.01 px, and the
  spec passed in both browsers before the final full run. Production build,
  strict TypeScript, lint, boundary and format checks pass.

## Limitations

- On Chromium, the writing page itself stalls for 400–900 ms per keystroke
  on books of about 110,000 words, with or without printing. This predates
  this ticket. The responsiveness test therefore compares typing during
  generation with a baseline on a smaller book rather than using a fixed
  threshold on the largest one.
- PDFs are not tagged for assistive technology. React-PDF does not produce
  tagged PDFs.
- Front matter (title page, contents) is supported by the renderer and
  counted in artifacts, but not offered on the page until ticket 18.
- The print page's main chunk is 3.7 MB (1.4 MB compressed), mostly
  React-PDF, PDF.js and embedded fonts. It is prepared for offline use with the rest of the app and
  loaded only by the print page. The writing and reader chunks are
  unchanged.
- Concurrent print tabs follow last-write-wins for the layout.
- Layout rows for books that were replaced are kept until ticket 26's
  cleanup.
- An app older than this version cannot open database version 6, as with
  earlier additive upgrades.
- No screen-reader session was run. Accessibility checks are automated:
  roles and names, live status, focus and target size at 360 px.
