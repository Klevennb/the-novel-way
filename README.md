# The Novel Way

Under **Storage and cleanup**, check the browser's capacity estimate and request
**Persistent storage** when supported. A denied request leaves writing available.
Browser data can still be cleared; persistence and restore points are not backups.
Keep full backups outside the browser. Quota failures retain your unsaved draft:
retry saving, download a recovery copy, or review the explicit cleanup choices.

Older saved books open read-only with **Upgrade saved book**. Download a full
backup first, save and close other tabs, then upgrade. The app verifies a pinned
safety copy and stages the converted book before activation. After interruption,
the original remains read-only; no upgrade repeats on launch. Review staged copies
under **Book backup**, or explicitly retry. Unknown newer data needs a compatible
app. If database opening fails, **Download storage diagnostic** attempts a
read-only copy including picture bytes; it is diagnostic material, not an
importable full backup. Keep browser data intact until recovery is complete.

Application updates wait for existing tabs to close and check stored version
compatibility before replacing caches. Save drafts before closing tabs. Keep the
same HTTPS origin (scheme, host and port): moving hosts requires downloading a
full backup from the old origin and restoring and checking it at the new one.

A local-first writing and reading workspace for a single book—from the first idea to a finished manuscript.

The Novel Way is being built for writers who want to organize chapters, keep notes alongside their prose, and see their work as a readable book. Its design puts preservation of writing first, with core work performed on the author's device rather than through a manuscript-hosting service.

**Current status: first browser release for Chrome and Firefox.** Open `/writing.html` (or the “Open the writing app” link) to create one book from a blank beginning (one chapter), a light outline (six chapters), or a guided three-act outline (nine chapters in three act groups). Edit book title/author details, choose any chapter, and write with local autosave. All starter manuscript text is empty; optional guidance lives in editable private chapter notes. An optional goal suggests 50,000 words over 30 days with editable dates and target. Under **Book details → Writing goal**, the goal adapts its daily suggestion (see below). The original editor, PDF, and storage demonstrations remain at `/` and use disposable sample data.

Open **Organize chapters** to create or rename chapters, drag them or use the keyboard-accessible move buttons, assign optional act groups, and set editorial status and a positive whole chapter word target. Status is independent of length. Remove chapter moves its writing, notes, status, target and ordering context into persistent trash; Restore returns it without replacing newer chapters. Empty manuscripts and acts are supported. Deleting/restoring chapters records labeled negative/positive manuscript growth; renaming and moving never add growth. Full backups include chapter trash and its activity. Unsaved chapter-detail forms participate in navigation guards and recovery downloads.

The writing screen shows Unsaved, Saving, Saved, and Save failed. Saved means the latest text and its dated word-count activity committed together. Failed saves retain the latest text; use Retry save or Download recovery copy. Closing after Saved and reopening the same browser profile restores the committed chapter. Keep the same origin, browser, and profile: browser storage is not an external backup.

Recovery downloads include the latest in-memory chapter, identities, versions, reporting timezone, and activity. Unsupported stored content opens in recovery mode with its original payload downloadable. Draft recovery JSON import remains a future ticket. Full-book backup download and restore are now available separately: choose Download full backup, then Choose full backup to preview and explicitly restore a `.novelway` package, including on a fresh installation. Current packages preserve all production chapters, act groups, private notes, book title/author, optional writing goal, canonical formatting, identities, timezone, writing activity, and retained recovery snapshots. A download request does not prove the file is stored durably; keep and check an external copy.

One tab controls editing. Additional tabs are read-only and refresh committed text. Use Take editing control to transfer ownership, or Release editing control after saving. If a closed or crashed tab still owns editing, explicit takeover is available. Ownership and revision checks inside each save prevent stale tabs from overwriting newer work, even when notifications are missed.

Conflicts show the committed chapter and the losing draft separately. Download the draft before explicitly continuing with the saved version; no automatic merge occurs. Internal navigation offers Stay, Save and continue, or Download draft and continue. The editor's recovery/navigation controls remain reachable if its presentation fails. Browser unload warnings are a best-effort supplement: unsaved in-memory writing cannot be guaranteed to survive every crash or forced shutdown.

## For writers and curious users

### What you can try today

The preview opens a single page with three demonstrations:

| Demonstration            | What it shows                                                                                                                                                        |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Editing and notes        | Edit sample prose with semantic formatting and inspect how passage and picture attachments behave as content changes. Try undo and redo.                             |
| Book-style PDF           | Generate a sample or a large illustrated fixture book locally, browse its pages, follow contents links, select text, and download the PDF shown in the viewer.       |
| Reliable browser storage | Run a disposable save-and-restore demonstration that injects a failed write and checks that the original data survives. Its temporary database is removed afterward. |

The PDF experiments include 50,000- and 150,000-word sample books, long titles, empty chapters, pictures, and Latin, Greek, and Cyrillic text. Results and limitations are documented in the [experiment report](docs/experiments/phase-0.md).

Unfinished onboarding resumes after a reload in the same tab. It is temporary setup, not a saved book or backup. Existing books reopen directly. To start another book, use **Start another book**: download a backup of the current book, then choose that downloaded file so it can be checked. Only a full backup holding the latest saved writing and every picture is accepted. You can keep writing while choosing the new book's template and details, but any change made after the check needs a new backup. Confirming pins the current book as a retained recovery copy and switches to the new book; nothing is merged, and any failure leaves the current book active. Fresh installations can restore a full backup without creating a template book first.

To continue a book on another computer without its picture files, use **Book transfer** (pictures not included): **Export JSON** downloads a `.json` file holding chapters, formatting, notes, writing history, goal, preferences, trash and retained recovery copies. Each picture keeps its place, caption, description and notes, but not its file. On a fresh installation choose **Import JSON** to preview and import it. Over an existing book, importing continues in **Start another book** and requires a checked full backup first. Imported writing history is not counted as new writing. Pictures show as "not included" until you select each one and choose **Reattach picture file…** in the Pictures panel. A JSON transfer is not a backup: keep full backups for picture files.

To read the book, choose **Read book** on the writing page (or open `/reader.html`). Chapters appear in manuscript order as long scrolling pages with their headings, emphasis, quotations, scene breaks, pictures and captions; private notes, starting guidance, statuses, act groups and placeholders are never shown. Use **Contents** (a drawer on phones and tablets, a side list on wider screens) or the previous/next chapter buttons to move between chapters. **Reading settings** change the reader's font, text size, line spacing, line length and paragraph spacing without affecting your writing surface, print layout or text. The reader remembers your chapter and the passage you were reading, by content rather than screen position, and returns to the nearest surviving passage if the text changes. A picture left out by a book transfer shows only its caption; a stored picture whose file is missing or damaged shows a message saying how to recover it. Reading works offline once prepared, and never takes editing control. Reader settings and your place are included in full backups and book transfers.

Choose **Fixed pages** in the reader to read the configured PDF, including enabled front matter. **Download PDF** downloads the same artifact shown there. Use Contents, Previous/Next page, or Page Up/Down while the PDF has focus; Fit width and Zoom work on phones and desktops without changing page breaks. **Scrolling reading** returns to the nearest passage. Layout changes regenerate pages and resolve your place by chapter and passage; a paragraph that spans pages can return to its beginning after regeneration. PDF failures leave scrolling and writing available. Fixed pages work offline once preparation finishes.

To make a PDF, choose **Print and PDF** on the writing page (or open `/print.html`). Choose a trim size, font (Noto Serif or Noto Sans), text size, line spacing, margins, first-line indent, paragraph spacing and picture widths; the recommended 6×9-inch layout is the starting point, and **Use the recommended layout** returns to it. These settings affect only the PDF, never your text or the writing and reading screens. The PDF is made on your computer a second after the saved book or layout changes, while you keep writing in another tab; the page shows progress, the page total and each chapter's page range, and lets you cancel or try again. **Download PDF** is offered only for a PDF of the current saved book. When the book has changed since the last PDF, the earlier one is offered separately, labeled with the saved revision it was made from. Under **Front matter**, add a title page, a contents, or both: the contents lists each chapter with the page it starts on and links to it, and continues onto further pages for long books. Pages are numbered from the first page of the PDF; the title page shows no number. Every chapter, including one with only a title, starts on a new page. Private notes, starting guidance, statuses, placeholders and picture file names never appear in the PDF; a picture left out by a book transfer prints only its caption, and a missing or damaged picture stops the PDF with a message saying how to fix it. Printing works offline once prepared. The print layout is included in full backups and book transfers.

Choose **Writing progress** on the writing page (or open `/progress.html`) to see saved manuscript words, each chapter's word count, status and optional word target, and daily net growth. Negative days are allowed. The chart and equivalent tables separate net text changes from chapter removal/restoration adjustments; chapter history keeps the name recorded at the time, including removed chapters. Counts include headings, quotations and picture captions, and exclude titles, notes, placeholders and descriptions. A progress page reports saved writing, so failed or unsaved edits appear after they are successfully saved. Dates stay in the book's fixed reporting timezone, including delayed saves across midnight. Progress works without a goal and offline once prepared. It does not estimate streaks or finish dates. Under **Estimated print pages**, progress shows each chapter's pages, any front matter and the total, counted from the PDF of your print layout. It shows "Calculating" until the first PDF is ready and never guesses from words. After the book or print layout changes, the previous counts stay visible but are marked out of date until the new PDF is ready. If no PDF can be made, the page says why and keeps word counts and writing available. A link opens the print layout settings.

Open **Idea board** on the writing page to collect characters, places, scenes and loose ideas as cards. Add a card with a type, title and text; select a card on the board or in **List view** to edit it, link it to chapters, or remove it. Drag cards to arrange them, or use **Position on the board** and the step buttons to move the selected card by keyboard; **Move earlier/later in list** sets the list order. Connect two cards with **From card**, **To card** and an optional label; cycles and several connections between the same cards are allowed. List view describes each card's text, chapters and connections in words. Links follow chapters when they are renamed or reordered; a link to a removed chapter is shown as unavailable and works again when the chapter is restored. Removed cards and connections wait in **Board trash**: restoring a card brings back the connections removed with it, while a connection you removed yourself stays removed until you restore it. Board text never counts as manuscript words and never appears in the reader or PDF. The board saves with your book, is read-only in tabs without editing control, keeps typed text after a failed save, and is included in full backups, book transfers, recovery copies and offline use.

Open **Mind maps** on the writing page to explore ideas in separate named maps, each growing from a central topic. Create a map with **New map name** and **Central topic**, choose it again with **Open mind map**, and rename or remove it. Select a node on the map or in **Outline view**, then add child or sibling branches, edit its title and notes, link it to chapters, collapse its branch, or remove it with everything under it. Drag a branch onto another node to move it there (Escape cancels), and drag the background or use the pan and zoom buttons to look around; the map remembers its view and collapsed branches. In Outline view, the arrow keys move through the tree and expand or collapse branches, Alt with an arrow key moves the selected branch up, down, in or out, Delete removes it and Enter edits it; **Move branch under** moves it anywhere else. A branch can never move inside itself. Removed branches and maps wait in **Map trash** with their nodes, order, chapter links and layout; a branch whose parent was removed later asks you to restore the parent first. Mind-map nodes are separate from idea-board cards. Map text never counts as manuscript words and never appears in the reader or PDF. Maps save with your book, are read-only in tabs without editing control, keep typed text after a failed save, and are included in full backups, book transfers, recovery copies and offline use.

Under **Book details → Writing goal**, set a positive word target and inclusive
start/end dates, save a revision to the goal, or remove it. Today's suggestion
stays steady while you write and adapts the next day in the book's fixed reporting
timezone. Saving a goal explicitly recalculates today's suggestion from your
current manuscript. Writing progress shows upcoming, complete and overdue goals
and links back to the controls. Goal-free writing still records all activity;
chapter targets and editorial statuses remain independent. Goals and their
same-day suggestion survive full backups, JSON transfers and offline reopening.

### What the release includes

The first browser release brings together:

- A chapter-based manuscript with rich text, pictures, and private notes.
- Chapter organization and optional starter outlines.
- An idea board and independent mind maps for brainstorming.
- Scrolling reading and fixed-page reading based on the exported PDF.
- Writing goals, activity tracking, word counts, and chapter progress.
- Local autosave, recovery history, full-book backups, and portable book transfer.

The release targets Chrome and Firefox only. It has no accounts, cloud sync, book library or desktop package, and exports only full backups (`.novelway`), JSON transfers and PDF. A future Windows application is part of the architectural direction. Measured limits and the [manual recovery checklist](docs/recovery-checklist.md) are in the [release verification review](docs/reviews/ticket-28.md).

### Data and offline behavior

The experiments run locally in the browser. PDF generation uses bundled fonts and local fixture pictures, without a remote conversion service. The preview does not require an account or provide cloud synchronization.

Offline behavior is tested **after the preview has loaded**, including writing, saving, and recovery downloads. Production builds support offline reopening after preparation; see the offline instructions below. Browser storage is device- and browser-specific. Full backups can move supported writing data between Chrome and Firefox. Restore pins the previous saved book and stages the incoming package before an atomic replacement; interrupted candidates and retained copies are reviewable from the backup controls. Corrupt, unsupported, oversized or incomplete packages leave the current book intact. Full backups include every picture file the book, its trash and retained recovery copies use, and verify each picture's hash on restore. Packages are limited to 256 MiB compressed, 384 MiB expanded and 4,096 ZIP entries; history is never silently pruned to fit.

Current PDF output is untagged and does not claim PDF/UA or screen-reader conformance. The bundled fonts cover the tested Latin, Greek, and Cyrillic characters; unsupported glyphs stop generation with an error.

## Run the preview locally

You will need Node.js 22.13 or newer, npm, and Chrome or Firefox. Initial dependency installation requires internet access.

Download or clone this repository, open a terminal in its root directory, and run:

```sh
npm ci
npm run dev
```

Open the localhost URL printed by Vite. Use sample text while exploring. To stop the local server, press **Ctrl+C** in the terminal.

To build and serve the production bundle locally:

```sh
npm run build
npm run preview
```

The build is written to `dist/`. This experimental bundle includes inline workers and fonts and currently produces a large-chunk warning; it is not the final application's performance target.

## For developers

### Technology and structure

The implementation uses strict TypeScript and Vite, with ProseMirror behind a canonical manuscript boundary, Dexie over IndexedDB for transactional storage, and React PDF plus PDF.js for generation and viewing. Zod validates inputs at boundaries. Vitest and Playwright exercise domain behavior and real browser integrations.

| Location                   | Responsibility                                                                             |
| -------------------------- | ------------------------------------------------------------------------------------------ |
| `src/features/manuscript/` | Canonical content, editor conversion, commands, and note-anchor mapping.                   |
| `src/features/book/`       | Writing model, validation, save session and screen; separate storage experiment contracts. |
| `src/features/print/`      | Print layout, print input, bundled fonts, worker generation, artifacts and the print page. |
| `src/platform/browser/`    | IndexedDB persistence, revision checks, and staged restore activation.                     |
| `experiments/`             | Runnable demonstrations and deterministic sample data.                                     |
| `tests/unit/`              | Document and anchor behavior tests.                                                        |
| `tests/browser/`           | Editor, PDF, storage, and offline browser checks.                                          |
| `docs/`                    | Architecture decisions, data-model plans, measured evidence, and reviews.                  |

The production target is a feature-based modular monolith. Manuscript content remains independent of editor JSON and rendered HTML. A single generated PDF supplies fixed-page viewing, export bytes, and page counts. Storage changes use transactions so related content and metadata commit together. The minimal writing screen uses DOM controls with injected application and file ports; React-based presentation can consume the same session without changing business rules.

Word-count algorithm v1 counts contiguous Unicode letters and numerals, including combining marks. Internal apostrophes and hyphens join words; emoji and punctuation do not count. Unspaced scripts count a contiguous sequence as one word, consistently across browsers rather than depending on installed language dictionaries. Only semantic manuscript text and picture captions count; titles, notes, descriptions and other metadata do not.

### Formatted writing and personal preferences

The writing screen supports paragraphs, three heading levels, bold, italic,
quotations and scene breaks. Select text and use the keyboard-accessible
formatting buttons; Undo/Redo and Ctrl/Cmd+Z restore content and formatting
within the current chapter editing session. Changing chapters or reopening
starts a new undo history. Scene breaks are inserted after the selected block
without removing its prose.

Paste accepts supported semantic HTML and plain text. Unsupported elements,
styles, links, lists, pictures and nested block structures open a warning
before any manuscript change. Choose **Paste plain text** or **Cancel paste**;
no unsupported content is silently stripped into the manuscript. Clipboard
pictures without text cannot be pasted as plain text; add pictures with the
Pictures panel instead.

**Pictures** sit between paragraphs. _Insert picture…_ accepts JPEG, PNG or
WebP files up to 20 MiB, which stay in this browser; a smaller display copy is
made locally. Each picture needs alt text or must be marked decorative, and may
have a caption (counted as manuscript words) and a small, medium or full-text
width. _Insert picture placeholder_ reserves a place with a description that
appears only while writing. Select a picture in the editor or in _Pictures in
this chapter_ to edit it, move it (Move up/down or Alt+Up/Alt+Down), replace its
file or remove it. Notes can be attached to a selected picture; they follow it
when it moves and become detached, not deleted, when it is removed. A failed or
interrupted upload leaves the chapter unchanged.

**Writing preferences** controls font family, size, line height, surface margins,
first-line indentation and paragraph spacing. Settings autosave with the book
and travel in full backups and recovery downloads. They apply only to the
writing surface; manuscript content and reader/print inputs are independent.
Formatting records zero net growth; preference changes create no writing
activity. Failed saves preserve both formatting and preferences for retry.

### Private chapter notes

Use **Add chapter note** in the private notes panel to keep plain-text authoring
material beside a chapter. Titles are optional. Notes autosave with the book,
stay outside manuscript counts and reader/print projections, and are included
in full backups and draft recovery downloads. A failed save retains new edits
until **Retry save** succeeds. Removal can be undone with **Undo last note
removal** during the current session; this undo history ends when the page closes.
Existing books and full backups from schema version 1 remain readable.

To attach a note to specific prose, select chapter text and choose **Add note
to selected passage**. The attachment follows the passage as you type, split,
merge, format, undo and redo. Partial deletion shortens it. **Go to passage**
selects the attached text. If the whole passage is deleted, the note stays in
the panel as **detached**, with its body and the last passage text and context.
Nothing moves it to a guessed location. Select new text and choose **Attach to
selected passage** to reattach it. Attachments and their excerpts are private:
they never appear in the manuscript, reader/print output or word counts, and
they travel with chapter trash, full backups and recovery downloads.

### Offline writing

Open `/writing.html` online from HTTPS or localhost and wait for **Ready to
reopen offline on this device**. The production build prepares all bundled
routes, fonts, dependencies, and worker resources automatically. You can then
close and reopen the app, write, save, and use local backups without a connection.
Development mode does not install a service worker.

If preparation fails, reconnect, check browser storage space/permissions, and
choose **Prepare offline use**. Preparation does not change the book. The very
first visit requires a connection; if essential cached files or site data are
removed, reconnect to load the app again. If essential HTML or JavaScript is
missing while the worker remains installed, an independent recovery page offers
retry instructions. Keep full book backups separately.

Application updates wait while existing app tabs remain open. Save your writing,
then close all app tabs and reopen to use an available update. No update forces
a reload. Deploy complete builds at the same origin and root path; see the
[offline asset decision](docs/adr/0006-versioned-offline-assets.md).

Every later feature must extend `tests/browser/offline*.spec.ts` for its new
routes, assets, and persisted data (including applicable backup, transfer, and
recovery checks). The build manifest automatically includes all emitted files.

### Testing and quality checks

Install the test browsers once:

```sh
npx playwright install chromium firefox
```

Run the checks in this order:

```sh
npm run format:check
npm run lint
npm run typecheck
npm run test:coverage
npm run test:browser
npm run coverage:merge
npm run build
npm run test:offline
```

Run `coverage:merge` immediately after the main browser suite: subsequent browser runs replace `test-results`. The gate requires 90% line/function coverage and 80% branch coverage for critical manuscript/book/persistence code, plus 80% overall line coverage. It uses unit coverage for the pure writing rules and session, Chromium coverage for browser-exercised adapters, and unit coverage for remaining files, avoiding duplicate instrumentation. Reports appear in `coverage/combined/`. Lint also checks public feature imports, domain/platform boundaries, and runtime dependency cycles.

Firefox runs the same behavioral checks but does not provide Playwright's V8 coverage data. Worker rendering is verified through real PDF artifacts and browser journeys; it is excluded from main-thread coverage. The Chromium suite also exercises native origin-quota failures; both browsers test injected transaction failures and capacity rejection. Large fixture tests allow up to five minutes.

For focused development:

```sh
npm test -- tests/unit/editor-anchors.test.ts
npm run test:browser -- tests/browser/storage-restore.spec.ts
npm run format
```

Release checks run in the main browser suite. `release-journey.spec.ts` takes every starting template through every authoring feature, both reading modes, progress, backup, JSON transfer to the other browser and book replacement. `release-accessibility.spec.ts` audits each page at 360, 390, 768, 1024 and 1440 CSS pixels: overflow, 24-pixel targets, text contrast, focus indicators, doubled text size and reduced motion. `release-performance.spec.ts` stores 50,000-word illustrated and 150,000-word books, then measures opening, typing while another tab paginates, backup size and viewer memory against recorded budgets. Its measurements are attached to the Playwright report.

Every text file is stored and checked out with LF line endings. `.gitattributes` (`* text=auto eol=lf`) overrides `core.autocrlf`, so `npm run format:check` passes on Windows too, and `.editorconfig` makes editors save new files with LF. A clone made before `.gitattributes` existed keeps its CRLF copies until they are checked out again: commit or stash local changes, then run `git rm --cached -r -q . && git reset --hard`.

Maintainers can refresh the checked-in evidence with `node scripts/record-evidence.mjs` immediately after a successful full browser suite, and `node scripts/record-evidence.mjs --offline` after the offline suite. These commands update files under `docs/evidence/`.

### Contributing

Read [AGENTS.md](AGENTS.md) for the engineering standards and [ARCHITECTURE.md](ARCHITECTURE.md) for dependency boundaries before changing code. Keep changes focused and add tests for meaningful behavior, especially content preservation, document transformations, and persistence failures.

When reporting a problem, include the browser/version, reproduction steps, expected behavior, and any relevant error message. Use a minimal sample rather than private manuscript content. Implementation work is tracked in [local Markdown tickets](.scratch/the-novel-way/issues); check their dependencies and completion markers before starting.

## Documentation

- [Product and implementation plan](docs/implementation-plan.md)
- [Architecture](ARCHITECTURE.md) and [data model/recovery design](docs/data-model.md)
- [Domain glossary](GLOSSARY.md)
- [Experiment results and known limits](docs/experiments/phase-0.md)
- [Editor-independent document decision](docs/adr/0001-editor-independent-manuscript.md)
- [Shared PDF artifact decision](docs/adr/0002-shared-pdf-artifact.md)
- [Print layout and PDF artifact decision](docs/adr/0016-print-layout-and-pdf-artifacts.md)
- [Optional front matter decision](docs/adr/0017-optional-front-matter.md)
- [Implementation review and resolved findings](docs/reviews/phase-0.md)
- [Release verification: evidence, measured limits and findings](docs/reviews/ticket-28.md)
- [Manual recovery checklist](docs/recovery-checklist.md)
- [Shared frozen session snapshots decision](docs/adr/0026-shared-frozen-session-snapshots.md)

## Third-party assets

Bundled Noto Serif and Noto Sans fonts use the SIL Open Font License; the license is included in [public/fonts/OFL.txt](public/fonts/OFL.txt). Dependencies retain their respective licenses.
