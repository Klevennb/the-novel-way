# Ticket 22 review

Reviewed December 10, 2026 against starting commit
`df70a7155f1ffc9795a2a0decae7cbb24be7e41a`. Spec:
`.scratch/the-novel-way/issues/22-progress-print-page-counts.md`. Decision:
[ADR 0020](../adr/0020-progress-print-page-counts.md).

## Changes

- `printPageCounts` and `printPagesState` (pure, progress feature) turn the
  print service snapshot into calculating, current, out-of-date and failed
  states. They check that front matter plus chapter pages equals the PDF
  total. Current also requires the artifact's saved revision to equal the
  revision whose words are shown.
- `mountPrintPages` renders the "Estimated print pages" section of the
  progress page: status line, an alert with Retry only where retrying can
  help, the total, an accessible chapter table with front matter and total
  rows, and a link to the print layout settings. Out-of-date counts are
  labeled in the text and caption, not only by style.
- `src/app/progress-pages.ts` composes the shared `PrintService`,
  `PrintWorkspace`, worker renderer and browser layout and picture stores.
  It is loaded by dynamic import, so word counts never wait for the PDF
  code. Each refresh re-reads the print layout.
- No stored data, schema, backup or transfer format changed.

## Verification

- Unit: `tests/unit/progress-print-pages.test.ts` covers all four
  front-matter combinations, title-only chapters, inconsistent artifacts,
  every activity state and real `PrintService` transitions: superseded runs
  finishing late, failure then retry, and a same-key later revision.
  `print-pages.ts` has 100% line and branch coverage.
- Browser (`tests/browser/progress-pages.spec.ts`): progress counts equal the
  page facts of the actual downloaded PDF (destinations and page total) for
  all four front-matter choices. The book includes a title-only chapter, a
  stored picture and an omitted picture. Font, size and picture-width changes
  show out-of-date counts, then the new PDF's counts. Unsupported glyphs fail
  with Retry while words and writing stay usable, and then recover. A missing
  picture file explains the fix without a useless retry. Last-known counts
  stay labeled out of date after a failure. Opening progress leaves the
  stored book unchanged.
- Offline: the production offline progress journey now also requires current
  page counts. It passed in Chromium and Firefox, along with the offline print
  journey.
- Full browser suite (Chromium and Firefox): 349 passed, 1 failed. The
  failure was Firefox's existing fixed-reader worker-release check (`live: 1`
  instead of 0), in code this ticket did not change. Rerun alone three times,
  it passed each time, so it is recorded as an intermittent timing failure,
  not fixed here.
- Merged coverage gate passes: 95.02% lines / 88.29% branches overall;
  critical code 94.37% lines / 89.53% branches / 92.08% functions.
- Strict TypeScript, ESLint, feature-boundary checks, production build and
  formatting of changed files pass. The progress entry chunk is 12.7 kB; the
  existing large print-bundle warning remains.
