# Browser release verification

December 25–26, 2026 on Windows, starting at `91dffdf` with PDF citations
merged. The bookshelf and core release tickets share this evidence.
**Release sign-off is pending the stock Firefox screen-reader check.**

## Data preservation and offline updates

Before the fix, the production worker refused a normal book twice in the
existing waiting-update test. A new saved-footnote case failed the same way.
The worker compared each document version to the latest one for equality.
Plain chapters still use 1 and chapters with footnotes alone use 2, while
citation references require 3. This prevented a compatible update from
installing. No writing was lost in the reproductions.

The worker now checks supported positive integer ranges for documents,
books and library entries. Word count compatibility remains exact. There is
no schema change or write to stored books. The tests cover updating with an
unsaved draft and a saved footnote and rejecting future or invalid versions
while retaining the old cache and stored bytes. All 38 assets matched the
production manifest hashes, including the bookshelf, setup, Trash, writing,
reader, print, progress and experiments HTML files.

The browser suites cover transactional migration from database 6, older
tabs, upgrade rollback and retry, recovery after quota failures, claim
takeover, independent copies, shared pictures, covers, saved settings,
search, last-edited chapters, both import formats, Trash and confirmed
removal. The new stopped-server journey starts at the prepared shelf,
creates a novel and cover, downloads and imports a full backup, searches
for the copy, edits it, then checks both books after reopening.

## Checks and measurements

| Command or profile                                                                                     | Observed result                                                                |
| ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| `npm run test:smoke`                                                                                   | 8 passed without retries                                                       |
| `npm run test:coverage` with one worker and one coverage processor                                     | 616 passed in 74 files                                                         |
| `npm run test:browser:coverage -- --workers=2`                                                         | 304 Chromium cases passed                                                      |
| `node scripts/browser-tests.mjs --profile=release --project=firefox --grep-invert=@stress --workers=2` | 302 Firefox cases passed                                                       |
| `npm run test:browser:stress`                                                                          | 11 passed before the new shelf benchmark. Both new cases passed separately     |
| `npm run test:browser:check`                                                                           | 619 development cases, 72 production offline cases                             |
| `npm run coverage:merge`                                                                               | Overall lines 94.10%. Critical lines 94.03%, functions 92.30%, branches 89.38% |
| `npm run build`                                                                                        | TypeScript and Vite passed with a large bundle warning                         |

The final `npm run test:offline -- --workers=2` run passed all 72 cases
(36 per browser) in 5.1 minutes. Formatting, lint, feature boundaries,
cycle detection and strict TypeScript checks passed.
After review, the test now rejects failed IndexedDB reads explicitly and
closes the connection on error. All 12 cases in `offline-storage-update.spec.ts`
passed again in both browsers combined.

The development runs preceded the production-only worker correction.
Smoke cases overlap the full matrix. The first offline pass had three
test failures. The JSON test matched both the cover and its caption in
each browser. It now checks the accessible card link. The new Chromium
journey reloaded before the guarded return finished. It now waits for the
two cards before reloading.

| Browser  | Fixture                   |     Open |   Reopen | Typing p95 |      Full backup |
| -------- | ------------------------- | -------: | -------: | ---------: | ---------------: |
| Chromium | 50,000 words, 12 pictures |   501 ms |   272 ms |      18 ms | 18,913,118 bytes |
| Chromium | 150,000 words, 4 pictures |   646 ms |   320 ms |      18 ms |  6,331,601 bytes |
| Firefox  | 50,000 words, 12 pictures | 1,253 ms |   731 ms |      15 ms | 18,913,120 bytes |
| Firefox  | 150,000 words, 4 pictures | 1,505 ms | 1,689 ms |      19 ms |  6,331,615 bytes |

Typing measured 131 keys per run while another tab generated pages.
The Chromium viewer memory check passed. Firefox lacks the equivalent
heap measurement. These are measurements on one machine.

The focused shelf benchmark used 100 independently imported 5,000-word
novels, 20 distinct cover IDs with a 2,000-pixel source, and 43 search
inputs. Time to list all titles was 399 ms in Chromium and 860 ms in
Firefox. The 95th percentile from input to the next animation frame was
18 ms and 76 ms respectively. Both recorded zero manuscript record
`get` calls and 20 asset lookups, with no additional lookups during search.
All displayed covers were at most 1,600 pixels high. The shelf still
loads all display copies. This test measures neither every IndexedDB
operation nor memory use for libraries with hundreds of distinct photos.

Desktop and 360-pixel screenshots showed unobstructed titles, usable
menus and visible keyboard focus. The narrow empty, storage error and
unavailable-entry views fit the viewport. Retry worked from the keyboard.
The layout suite also checked doubled text. PDFs remain untagged.

## Outstanding manual check

The [original Firefox finding](ticket-28.md) still reproduces in a separate
Playwright diagnostic. Both exact and partial `getByLabel("Chapter notes")`
queries followed by `locator("option").allTextContents()` crashed the
Firefox page after JSON import. Both passed on Chromium. The role selector
and keyboard interaction worked in both browsers and exposed the expected
passage. A small standalone select with the same labels did not crash.
This does not establish whether stock Firefox is affected.

Installed Firefox 148.0.2 opened in a fresh temporary profile. Both desktop
interfaces timed out while inspecting its setup window with an expired
continuation. Narrator never started. The temporary Firefox instance was
closed. To finish verification with a screen reader, use a fresh Firefox
profile and the following steps.

1. Run `npm run dev` and open `/setup.html` at the displayed local address.
2. Start Windows Narrator. Under Book transfer, import the blank-template
   release journey's JSON file. This run left a synthetic copy at
   `test-results/verification/blank-transfer.json` in the working directory.
3. Choose Chapter 1 and wait two seconds. Use the keyboard to reach Chapter
   notes. Check that the chapter, passage and picture choices are announced,
   that the passage selects “roofs” and that the omitted picture retains its
   note. Confirm the tab remains responsive and the text stays intact.
4. Close Narrator and the test profile. Record the Firefox and Narrator
   versions and observed result before signing off ticket 28.

## Narrator check, December 31, 2026

On the writing page, after the transfer import, Narrator repeated “Default
title cover, Today's suggested target…” and restarted every few seconds,
so the page could not be read. The page re-renders every two seconds to
notice other tabs, and each render rewrote the cover status and goal
summary live regions with the same words; Narrator announces every rewrite.
Progress (page count status), Print (PDF status) and Beta Reading (round
summary) did the same. Views now write announced text only when it changes
(`shared/ui/live-text.ts`), and `tests/browser/live-regions.spec.ts` checks
that the writing page (also with unsaved forms), Progress, Reader, Print,
Beta Reading, Trash and the bookshelf announce nothing while idle, in both
browsers. The chapter notes steps were not reached; repeat the check above
after this fix.

## Narrator recheck, December 31, 2026

After the live-region fix merged (#58), the maintainer repeated the steps
above in stock Firefox 155.0.1 with Windows Narrator on Windows 11 26H2
(build 26300.10251), and reported that the check passed. The steps covered
the announced chapter, passage and picture choices, the passage note
quoting “roofs”, and the omitted picture keeping its note. The Playwright
Firefox crash with the label locator stays a test-browser diagnostic;
stock Firefox with a screen reader was not affected in this check. Ticket 28
is signed off.
