# Ticket 28 review: verify the complete browser release

Reviewed December 11, 2026 against `main` (`4c56258`). Spec:
`.scratch/the-novel-way/issues/28-verify-browser-release.md`.
Decision: [ADR 0026](../adr/0026-shared-frozen-session-snapshots.md).
Recovery: [manual recovery checklist](../recovery-checklist.md).

Environment: Windows 11, Node 22.16.0, Playwright 1.65.2 with Chromium
159.0.8154.6 and Firefox 159.0 (Playwright builds). Times are from this one
machine; they are measurements, not guarantees.

## Defects found and fixed

1. **Typing stalled on long books.** Every read of `WritingSession.state`
   deep-copied the whole book, and the writing views read it many times per
   keystroke. With a 50,000-word book, median key-to-frame latency was 1.4 s
   with no other tab (40 keys) and 2.2 s while another tab paginated
   (131 keys, p95 5.1 s). The 150,000-word book reached a 7.0 s median
   (p95 17.6 s). The session now shares one deeply frozen snapshot until its
   state changes. Activity validation also stopped constructing a date
   formatter per entry. Measured p95 is now 16–19 ms in both browsers. Unit
   regressions cover snapshot sharing, freezing and the formatter cache.
2. **The fixed-page viewer leaked memory.** Each viewer created a PDF.js
   localization whose observer stayed attached to the long-lived reader
   container, retaining about 80 KB of message bundles per open, without
   limit. A heap-snapshot diff identified `DOMLocalization`/`FluentBundle`.
   The viewer now owns the localization, applies it to keep page landmark
   labels, and destroys it on close. The Chromium regression test fails
   without the fix (372 KB of growth across the last cycles) and passes with it.
3. **Touch targets below WCAG 2.2 AA (24 px).** On the writing page, page links
   and disclosure summaries were 19 px tall. File pickers were 21 px.
   Onboarding radio/checkbox labels were 20 px and chapter status/act selects
   19–22 px. They now use the existing 44 px `--touch-target` token.
4. **Doubled text overflowed phones.** On a 390 px screen at 200% text, the
   print layout form, idea board and mind map panels were wider than the page.
   Fieldset minimum widths, intrinsic control widths and an
   `minmax(18rem, 1fr)` grid caused it. Controls and groups now shrink.
5. **Date fields had no focus indicator in Chromium.** Focus lands inside the
   date field's internal parts, so `:focus-visible` never matched. The shared
   focus ring now also applies through `:focus-within`.
6. **README text.** The README stated an early preview, referred to goal
   calculations as future work and contained three replacement characters.
   It now describes the release scope, limits and checks.

No unresolved content-loss or PDF-consistency defect was found.

## Release checks added

- `release-journey.spec.ts`, once per template (blank, light, three-act), in
  both browsers. It runs formatted prose (heading, bold, quotation, scene
  break), a chapter note, a passage note and a picture note. It creates,
  describes, removes, restores and moves chapters, keeps one in trash and sets
  writing preferences. It revises the goal and adds a board card, a mind map
  and a copy of a map node to the board with a connection. The book then passes
  through the scrolling reader (every chapter, private text absent), fixed
  pages (PDF text and metadata private-free, destinations in order) and
  progress (page rows sum to the PDF total, goal pace shown). The test
  downloads a full backup and a JSON transfer, and checks that exporting and
  reading left the stored book and pictures unchanged. The backup is restored
  in a fresh profile of **the other browser**, where the stored book equals
  the source exactly and picture records match. The JSON is imported in
  another fresh profile of the other browser. There, the book equals the
  source apart from picture file references, activity history is identical,
  no pictures are stored, and passage and picture notes stay attached. Last, a
  verified replacement starts a new book and keeps the release book
  restorable. The Chromium and Firefox projects together cover both directions.
- `release-accessibility.spec.ts`: onboarding, writing (all panels open),
  reader, reader contents, print and progress at 360, 390, 768, 1024 and 1440
  CSS pixels. It checks horizontal overflow, 24 px targets (a wrapping label
  counts as the target) and WCAG AA text contrast. It also checks overflow at
  200% text on a phone, and that no motion runs with reduced motion requested.
  Every Tab stop must show an outline or shadow at phone and desktop widths.
  Fixed pages must render text and annotation layers without overflow at
  360 and 1440 px.
- `release-performance.spec.ts`: 50,000-word illustrated (25 chapters,
  12 pictures) and 150,000-word (50 chapters, 4 pictures) books, with
  incompressible 512×384 PNGs, stored through the real backup repository.
- `chromium/viewer-memory.spec.ts`: 16 fixed-page open/close cycles must reach
  a steady garbage-collected heap, and page landmarks must stay labelled.

Existing suites already cover the rest of the criteria, and they pass in this
run. Interrupted saves are covered by `storage-failures`, `formatted-recovery`,
`chapter-note-command-recovery` and `progress-save`. Interrupted restores and
replacements: `backup-failures`, `storage-restore`,
`book-replacement-handoff` and `book-transfer-handoff`. Interrupted migrations:
`storage-upgrade` and `offline-storage-upgrade`. Simultaneous tabs:
`writing-tabs`, `writing-ownership` and `storage-conflicts`. Storage pressure:
`chromium/quota`, `chromium/backup-quota` and `storage-durability`. Stale print
races: `print-races`. Unknown content: `storage-upgrade`, `reader-recovery`
and `print-recovery`. Byte equality between viewer and export:
`fixed-reader` and `print-export`. Offline behavior: the `offline-*` suite.

## Measurements

From the uninstrumented `release-performance` run after the fixes. Typing is
131 keys at 40 ms intervals while a print tab regenerates the PDF. Latency is
measured from keydown to the following frame. Opening is wall-clock time until
the stored chapter is displayed.

| Browser  | Book                      | Open / reopen / reader (ms) | Typing p50 / p95 / max (ms) | PDF pages | Full backup (bytes) | JSON transfer (bytes) |
| -------- | ------------------------- | --------------------------- | --------------------------- | --------- | ------------------- | --------------------- |
| Chromium | 50,000 words, 12 pictures | 563 / 462 / 526             | 11 / 18 / 21                | 175       | 18,913,085          | 877,508               |
| Chromium | 150,000 words, 4 pictures | 587 / 571 / 553             | 13 / 19 / 28                | 454       | 6,331,586           | 2,447,906             |
| Firefox  | 50,000 words, 12 pictures | 1,019 / 894 / 790           | 10 / 16 / 26                | 175       | 18,913,073          | 877,508               |
| Firefox  | 150,000 words, 4 pictures | 1,246 / 1,333 / 996         | 14 / 19 / 40                | 454       | 6,331,624           | 2,447,906             |

Before the session fix, typing in Chromium measured p50/p95 of 2,182/5,075 ms
(50,000 words) and 7,047/17,562 ms (150,000 words).

The fixtures hold 9.4 MB and 3.1 MB of picture bytes. Backups are about twice
that, because original and display copies are both kept. Chromium's
garbage-collected heap (before / fixed pages open / after closing) was
9.1 / 11.4 / 11.0 MB for 50,000 words and 10.5 / 14.1 / 13.2 MB for
150,000 words. Across 20 viewer cycles of a 50,000-word book, the heap grew
from 11.3 to 12.1 MB over cycles 10–20 before the fix, and stayed between
10.69 and 10.72 MB after it.

## Verification

- `npm run lint`: ESLint, feature boundaries and runtime dependency cycles pass.
- `npm run typecheck` passes. `npm run test:coverage`: 400 of 400 unit and
  integration tests pass.
- `npm run test:browser` (Chromium with coverage, plus Firefox): 451 of 453
  checks passed in 32.7 minutes. Neither failure was a product defect, and both
  were fixed:
  - The new memory test measured Chromium's heap while the suite's V8 coverage
    was retaining per-function data (645 KB of growth). It now measures in its
    own uninstrumented page.
  - The new Firefox 50,000-word performance check read the previous PDF's
    status line right after a save and parsed no page count. It now waits for
    the PDF made from the saved revision.
  - Re-run under the same coverage settings, both specs pass (5 of 5). The
    journey, accessibility and existing suites all passed in the full run. No
    assertion was weakened.
- `npm run coverage:merge` (from the full run) passes its gate: 95.00% of
  handwritten lines overall; critical domain/persistence 94.33% lines,
  94.16% functions, 89.28% branches.
- `npm run build` succeeds, with the existing large-chunk advisory.
- `npm run test:offline`: 42 of 42 production offline journeys pass in Chromium
  and Firefox. They cover unopened reading routes, fonts, picture derivatives,
  editor/PDF workers, recovery actions and update handling, and the fixed
  viewer's localization runs without network access.
- Formatting: every file I changed or added passes Prettier. The repository-wide
  check differs only in working-copy line endings (see Limits).

## Limits

- **Measured, not guaranteed.** These limits come from this machine.
  Performance budgets assert opening under 15 s and typing p95 under 100 ms.
  Measured values are far below both. Fixtures above 150,000 words were not
  measured.
- **Memory.** Heap figures are Chromium's garbage-collected JavaScript heap
  for the page. They exclude PDF.js and print workers, and native memory.
  Firefox exposes no equivalent, so its memory is not measured. Leaving fixed
  pages keeps about 2–3 MB more than before the first open. That memory stays
  flat across later cycles: the current artifact and warmed-up code.
- **Backup size.** A full backup stores each picture's original and display
  copy. Seeded fixtures use the same bytes for both, so their backups are
  about twice the picture bytes. Uploaded pictures get a smaller display copy.
- **Accessibility.** The automated audit is a heuristic. It is not a WCAG
  conformance claim and does not replace testing with a screen reader. The
  generated PDF is still untagged (no PDF/UA). Contrast is computed against
  the nearest opaque background, not images or gradients. Interactive text is
  checked only in its default state.
- **Unresolved: a Firefox content-process crash under Playwright.** After a
  JSON import, opening the chapter with notes and evaluating
  `getByLabel("Chapter notes").locator("option")` crashed Playwright's Firefox
  in 16 of 16 attempts. Role and CSS locators for the same options never
  crashed (0 of 6). Direct in-page reads (`HTMLSelectElement.labels`, option
  text, `outerHTML`) lost the page once, in the first of about 20 attempts, and
  this was not reproduced. The evidence points to Playwright's patched Firefox
  build, but an app-triggered Firefox bug is not ruled out. Before release,
  check this state manually in stock Firefox with a screen reader. To
  reproduce: export a JSON transfer from the blank-template journey's book (its
  chapter has a chapter note, a passage note and a picture note). Import it
  into a fresh Firefox profile, select **Chapter 1**, wait two seconds, then
  run the locator. The journey uses the role locator. Checked afterwards: stock
  Firefox 155.0.1 with Windows Narrator passed on December 31, 2026 (see the
  [bookshelf release report](bookshelf-release.md)).
- **Line endings.** With `core.autocrlf=true`, 28 files from ticket 27 are
  checked out with CRLF and fail `prettier --check`, although the repository
  stores LF. `prettier --check --end-of-line auto .` passes. They were left
  unchanged to avoid churn. Fixed afterwards: `.gitattributes` now forces LF
  checkouts (see README).
- **Scope.** No accounts, cloud sync, book library, desktop package or other
  export formats were added.
