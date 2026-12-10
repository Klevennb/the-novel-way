# Ticket 19 review

Reviewed December 10, 2026 against starting commit
`c95da34d01c362a3c5c5833ee5f73949761a784b`. Spec:
`.scratch/the-novel-way/issues/19-fixed-page-reader.md`. Decision:
[ADR 0018](../adr/0018-fixed-page-reader.md).

## Result

The reader offers PDF pages and semantic scrolling on the same route.
PrintWorkspace and PrintService supply the current immutable artifact to
PDF.js and Download PDF. The PDF retains text and annotation layers,
front matter, contents links and physical numbering. Fit width and zoom
change scale only. A validated optional artifact/page hint travels with
reading state through existing backups, transfers and recovery snapshots.
New artifacts resolve chapter/block identity and surviving-content fallback.

Block-level fallback is deliberate: a paragraph spanning pages may return
to its beginning after regeneration. A surviving scrolling character offset
is preserved during a mode round trip until the reader navigates PDF pages.
The PDF remains untagged; semantic scrolling stays available for accessible
reading and when PDF generation fails.

## Standards

Parallel standards review initially found a potentially hanging viewer mount
and an unhandled retry-storage rejection. Both were corrected. Parsing,
first-page loading and pagesinit now share cancellation and a bounded startup
wait; cancellation destroys the loading task and terminates its worker.
Teardown aborts viewer observers/listeners and removes page layers. Retry
errors have visible messages. Final standards re-review: **0 findings**.

## Spec

Parallel spec review found restoration overwriting semantic offsets and
valid duplicate block IDs colliding across chapters. Restoration now
suppresses position recording while selecting its initial page. Renderer
version 3 uses distinct chapter and chapter/block destination namespaces.
Added regressions cover nonzero offsets on later pages, duplicate block IDs,
exact viewer/download bytes, worker termination and valid picture changes.
Final spec re-review: **0 findings**.

## Verification

- Final unit suite with coverage: **260 tests passed, 36 files**.
- Strict TypeScript and the production build passed. The build retains the
  existing large PDF-bundle warning.
- Lint and feature-boundary checks passed. Prettier passes for changed files.
  Repository-wide `format:check` reports 67 existing formatting failures in
  unchanged files; they were left outside this feature.
- Production Chromium offline checks: **3 passed** (scrolling reader,
  fixed reader with bundled viewer/fonts, print generation/download).
- Firefox retry: `browserContext.newPage: Target crashed` before app loading;
  four remaining fixed-reader tests did not run after the first launch
  failure. Cross-browser backup/transfer journeys hit the same browser issue.

- Full Chromium run: **154 passed, 5 failed**. Three failures are the
  Firefox launches inside cross-browser backup/transfer tests. One test lost
  its page execution context during navigation, and the 200% text-size check
  exposed header overflow. The header now wraps, and the final focused run
  passes both of those checks.
- Final focused Chromium run: **16 passed**, including all six fixed-reader
  journeys, existing responsive-reader checks and both print regressions.
  This covers widths 360 to 1440, 200% text, 44 px PDF controls, front matter,
  links, selection, semantic round trips, deleted-content fallback, picture
  regeneration/failure, byte identity, cancelled/completed workers and removal
  of the last chapter. The 390 px fixed reader was also inspected visually.
- Combined coverage passes the repository gate: **94.45% lines / 88.16%
  branches overall**; critical editor/persistence code **94.17% lines /
  89.45% branches**.

The full browser command is not reported as green: the Firefox launch issue
remains unverified in this environment. No tests were removed, disabled or weakened.

## Follow-up verification during ticket 20

The full browser suite subsequently passed **340 tests in Chromium and
Firefox**. All six fixed-reader journeys now pass in Firefox. Running the
checks outside the workspace execution restrictions avoids the pre-page
Firefox crash without changing application code or Firefox's own sandbox.
See [ticket 20 verification](ticket-20.md). The earlier test results above
remain the record of that original run; its Firefox launch blocker is now
resolved.
