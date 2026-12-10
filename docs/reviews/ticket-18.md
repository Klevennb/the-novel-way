# Ticket 18 review

Reviewed December 10, 2026 against `0d6be6e`. Originating spec:
`.scratch/the-novel-way/issues/18-optional-front-matter.md`. Decision:
[ADR 0017](../adr/0017-optional-front-matter.md).

## Decisions taken without the author

These follow the data model ("print settings include … front-matter
flags") and the ticket. They are easy to revisit.

- The two flags are stored in the print layout (`frontMatter`), not in the
  book, so choosing them never makes a book revision. A layout without them
  reads as no front matter, so no database, backup or transfer format was
  bumped. A ticket-17 build refuses a backup or transfer whose layout has
  the field, rather than dropping it.
- Both default to off, which keeps the PDF of an existing book unchanged
  until the author opts in.
- "Use the recommended layout" keeps the front-matter choice.
- The contents number is aligned with the first line of a wrapped title.
- There is no dot leader between title and number.

## Changes

- `print-layout.ts`: `frontMatterSchema`, `noFrontMatter()` and the
  defaulted `frontMatter` field; `PrintInput.frontMatter` is gone and
  `buildPrintInput` takes three arguments. `PRINT_RENDERER_VERSION` is 2.
- `print-passes.ts` (new, pure): `settlePages` and `checkFrontMatter`,
  `ContentsNotSettledError` with an actionable message, `MAX_PRINT_PASSES`.
  `generatePdf` uses them and accepts `maxPasses` for tests.
- `render-front-matter.tsx` (new): title page without a numeral; contents
  rows with a 3.5 em reserved number column, links to chapter destinations,
  and the footer on every contents page. `print-styles.ts` and
  `render-text.tsx` were split out of `render-book.tsx` (332 → 170 lines).
- `print-layout-view.ts`: a "Front matter" fieldset with "Title page" and
  "Contents" checkboxes and descriptions.

## Risk addressed

**Contents numbers could move titles.** In ticket 17 each entry was one
text line, `title    N`, and the first pass printed `?`. Different digits
could rewrap a title and move every later chapter. The reserved number
column takes that out of the layout.

## Verification

- Unit (Vitest):
  - `print-passes.test.ts`: one pass without contents; printed starts
    carried from the previous pass until they agree; a contents that grows a
    page; non-convergence as `ContentsNotSettledError` with its actionable
    message; a missing chapter counted as a difference; the pass budget;
    a failing pass. Front-matter page counts for all four combinations.
  - `print-layout.test.ts`: defaults to no front matter; an earlier layout
    without the flags reads as none; invalid or extra flags are refused;
    copies are independent.
  - `print-content.test.ts`: the key changes with each flag.
  - `print-workspace.test.ts`: each choice is saved and requests a new PDF
    without touching the book.
  - `print-service.test.ts`: non-convergence shows as a failure with the
    actionable message and publishes nothing.
  - `print-backup.test.ts`: front matter round-trips through backups
    (format 4) and transfers (format 3), and ticket-17 layouts restore as
    none.
- Browser (Chromium and Firefox), on actual PDFs:
  - `print-front-matter.spec.ts`: all four combinations chosen on the
    page. For each PDF the test checks:
    - the front-matter page count
    - a numeral on every page except the title page, matching its physical
      index
    - no blank pages
    - chapters starting directly after the front matter
    - contents numbers in their column equal to the chapter destinations,
      with titles never reaching into the column
    - contents links to every chapter, and none elsewhere
    - range-table totals
    - private notes and the author name absent from the text, metadata and
      bytes
    - the book unchanged, and the choice remembered and kept by "Use the
      recommended layout"

    A 64-chapter, 100+ page book has three contents pages, wrapped long
    titles and three-digit numbers. Non-convergence is tested with a
    one-pass budget, and a settled PDF takes two passes.

  - `print-recovery.spec.ts`: a backup and a transfer restored into fresh
    databases keep the choice, and the page shows it. The front-matter rows
    meet the 44 px target at 360 and 1024 px.
  - `offline-print.spec.ts` (production build): adding a contents offline
    makes a PDF with one front-matter page, and the choice survives a
    reload.
  - The phase-0 print specs run with front matter moved into the layout.
- Full runs after the final code change:
  - Unit: 255 passed.
  - Browser: 306 passed. A later run for coverage had one Chromium failure
    in `passage-notes.spec.ts` ("a failed save keeps prose and attachments
    together until retry"). That spec does not touch print, passed in the
    previous full run, and passed 15 of 15 when repeated in isolation.
  - Offline (production build): 28 passed.
  - Merged coverage: 94.1% lines and 87.6% branches overall, 92.1% lines
    for the print feature, 97.0% lines for `print-passes.ts`. Critical
    editor/persistence code: 94.2% lines, 89.4% branches.
  - The production build, strict TypeScript, lint and boundary checks
    pass, and Prettier passes on every changed file.
- One full run failed before the final change: the 44 px target check
  measured the 20 px checkboxes themselves. Each label now wraps its
  checkbox and is the measured 44 px row.
- Renderer code runs only in the PDF worker, which coverage does not
  instrument (`print-styles.ts`, `render-text.tsx`,
  `render-front-matter.tsx`, as with `validate-pictures.ts` before). Its
  output is checked through the PDF assertions above.

## Limitations

- The PDF is still untagged.
- No screen-reader session was run. The checks for the new controls are
  automated: roles, names, descriptions and target size.
- A contents row taller than a page (a single chapter title of hundreds of
  words) splits across pages with its number on the first part. This was
  not tested.
- The title page shows only the book title. The author name is
  deliberately not printed, because ADR 0016 keeps it out of print input.
