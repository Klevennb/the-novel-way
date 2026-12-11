# The Novel Way implementation plan

Status: Implementation plan prepared after the design interview, updated December 2, 2026. Product decisions below are confirmed. Tickets 01–03 now have runnable editor, PDF, and browser transaction experiments; [the evidence report](experiments/phase-0.md) records the accepted boundaries and limitations. Tickets 04–28 remain unimplemented. Technical choices outside those experiments and explicitly labeled defaults remain recommendations to validate.

Supporting documents: [architecture](../ARCHITECTURE.md), [data model and recovery](data-model.md), and [domain glossary](../GLOSSARY.md). [AGENTS.md](../AGENTS.md) remains the engineering standard.

## Confirmed direction

- Deliver a browser application first, structured for a future Windows desktop application.
- Target Chrome and Firefox for the first release. Provide mobile layouts for the title page, reader table of contents, both chapter-reading modes, and reading settings. Design onboarding, editing, notes, brainstorming, and progress for desktop first. Preserve print pagination at mobile sizes, while scrolling reading adapts to the available width. This scope does not introduce separate reader accounts.
- Keep book data local to the browser in the first release, without accounts or cloud synchronization. Support backup and restore for preservation and manual transfer between devices.
- Support starting a new book, pasting text into chapters, restoring The Novel Way backups, and importing/exporting a standalone The Novel Way JSON transfer file. The JSON file transfers the book between computers without picture files. Importing external document formats, including Word, is outside the first release's scope.
- Provide periodic automatic restore points, recoverable deleted chapters and brainstorming items, and downloadable full-book backups. Preserve the current version before restoring earlier work. Local recovery history and downloaded backups are separate protections. Named milestones and side-by-side version comparisons are outside the first release's scope; recommended retention and recovery details appear below.
- Design the application around creating and reading one book.
- Keep one active book with no book library or project switcher. Allow starting another book through an explicit replacement workflow that requires a full backup of the current book before replacement, then offers onboarding again. Do not discard the current book if backup or replacement fails.
- Keep core writing functionality available offline and prioritize preservation of author content, following AGENTS.md.
- Give each chapter a dedicated editing surface with text, pictures, and author-only notes.
- Support chapter-wide notes and notes attached to specific passages or pictures. If attached content is deleted, preserve the note and visibly mark its attachment as missing.
- Place pictures in movable blocks between paragraphs, with optional captions, accessibility descriptions, and a small set of width choices. Empty picture placeholders appear only in the editor. Text wrapping around pictures is outside the first release's scope.
- Provide a table of contents, brainstorming area, editor view, reader view, and progress page with chapter-level detail.
- Provide a flexible idea board with movable idea cards for characters, places, scenes, and loose ideas; visual connections; and links to chapters. Include a list view supporting keyboard access.
- Also provide multiple named mind maps per book, separate from the idea board, with independent nodes. Authors can keep separate maps for plot, characters, settings, or chapters. An explicit "Copy to idea board" action creates a card from a node; subsequent edits to either do not update the other. Recommended map interactions appear below. Dedicated character-relationship and plot-timeline tools remain outside the first release's scope.
- During onboarding, offer an optional writing goal suggesting 50,000 words over 30 days, with editable target word count and start/end dates. Allow the author to skip the goal while retaining chapter word counts and writing activity tracking.
- Adjust the suggested daily word target each day using words remaining and days remaining. Getting ahead lowers the next day's target; falling behind raises it. Allow changes to the overall word target and dates. Recommended date-boundary and overdue-goal rules appear below.
- Measure daily writing progress as net manuscript word-count growth: adding 800 words and deleting 300 yields +500 words. Permit negative daily growth. Exclude notes and brainstorming from manuscript word counts; recommended counting and non-writing operation rules appear below.
- Track chapter status using author-controlled Not started, Drafting, Revising, and Complete states, allowing transitions in either direction. Support optional chapter word targets. Reaching a word target never automatically marks a chapter complete.
- Show estimated printed-book page counts for each chapter and the whole manuscript on the progress page, calculated from a configurable print layout initially set to 6 x 9 inches. Account for font, margins, spacing, pictures, and chapter breaks. Label counts as estimates until a matching print export is generated. Print layout is separate from scrolling reader-view presentation.
- Include manuscript pictures in the reader view and exclude author-only notes.
- Reader view is an in-app reading mode for the author in the first release. A standalone interactive reading experience for other people is outside that release's scope.
- Let the author switch reader view between long scrolling chapters and paginated reading. Retain pictures within the prose, chapter navigation, and a remembered reading position. Paginated reading uses the same print layout, page breaks, and numbering as the PDF and progress page counts. Zoom changes display size without reflowing pages; scrolling mode remains available for smaller screens.
- Support PDF as the first-release manuscript export format, always paginated using the configured print layout regardless of the active reader mode. Exclude author-only notes and brainstorming. Full book backup/restore is separate from manuscript export; Word and EPUB exports are outside the first release's scope.
- Support an optional title page and an optional generated table of contents before the first chapter in the paginated book. Include enabled front-matter pages in the total page count, with chapter page counts shown separately. Expanded front-matter types are outside the first release's scope.
- Begin each chapter on the next new page, allowing either left- or right-hand starts. Do not insert blank pages to force right-hand starts. Apply this rule consistently to paginated reading, PDF export, and progress page counts.
- Offer three writing-structure templates during first-use onboarding. All support pictures and notes, and create editable starter chapters:
  - Blank beginning: one empty chapter.
  - Light chapter outline: six chapters.
  - Guided three-act outline: nine chapters grouped across three acts.
- Keep template guidance in author-only notes, with manuscript text initially empty. Allow authors to rename, reorder, add, and remove chapters.
- Support a focused writing challenge experience without naming an external writing challenge in the product.
- Use the reference folder as loose visual guidance, with original product wording and the name The Novel Way.

## Portability requirements

- Keep manuscript rules and application workflows independent of browser and desktop APIs.
- Access persistence, media storage, and file import/export through explicit interfaces with platform-specific implementations.
- Reuse the presentation and application layers in a future Windows desktop application where practical.
- Include a versioned, portable backup format in the implementation plan so browser-authored books can be transferred to the future desktop application.
- Defer the desktop packaging technology until its requirements are established.

## Recommended interaction defaults

These fill in details not explicitly selected during the interview. They are concrete planning recommendations, not additional confirmed requirements.

| Area | Proposed first-release behavior |
| --- | --- |
| Onboarding | Book title, optional author name, template preview, optional goal, then create the book in one transaction. Allow restoring a backup instead. Resume interrupted setup without partially creating chapters. |
| Template wording | Use original guidance. Light outline: opening, disruption, complications, turning point, confrontation, aftermath. Guided outline: three chapter prompts within each of setup, escalation, resolution. Guidance is editable notes; no sample prose is inserted. |
| Chapter organization | Optional single-level act groups; three groups for the guided template. Group headings organize the contents and do not create separate printed act pages. Chapter identities survive moves and renaming. |
| Editing | Paragraphs, headings, bold, italic, block quotations, scene breaks, undo/redo, and picture blocks. Paste supported text formatting through validation; warn about unsupported rich content and offer plain text. Never silently lose existing stored content. |
| Notes | Plain-text notes with optional titles, linked to a chapter, text range, or picture block. Show detached notes in the chapter's notes panel with a reattach action. Preserve notes during undo/redo, splits, merges, and chapter recovery. |
| Pictures | Initially accept JPEG, PNG, and WebP uploads; preserve originals and produce local display/print derivatives. Width choices: small, medium, full text width. Keep aspect ratio. Require alt text or an explicit decorative designation. No remote image hotlinks. |
| Idea board | One board per book; text cards with kind, title, body, chapter links, position, and labeled connections. Provide keyboard actions for every drag interaction and equivalent list operations. |
| Mind maps | Each named map has a central topic and an ordered tree of branches. Support add, rename, edit, move/reparent, collapse, expand, pan, zoom, and a keyboard-accessible outline. Reject cycles; retain a removed subtree in recovery. No automatic synchronization with board cards. |
| Reading | Remember a semantic chapter/block position as well as page position for the current print revision. Switching modes or changing print layout finds the nearest surviving content. Hide notes, planning summaries, status badges, and empty picture placeholders from reading content. |
| Appearance | Warm neutral surfaces, restrained green accents, serif prose and sans-serif controls, minimal shadows. Use original labels, icons, examples, and composition; do not copy Stitch wording. Start with a light theme and independently configurable writing, scrolling-reading, and print typography. |
| Responsive reading | Validate 360, 390, 768, and 1024 CSS-pixel widths plus desktop. Collapse navigation into a drawer; preserve touch targets and keyboard focus. Fixed pages offer fit-width and zoom without changing page breaks. Full authoring on small screens is deferred. |
| Print defaults | 6 x 9 inches, a bundled serif at 11 pt, 1.35 line height, 0.75-inch margins, adjustable indentation and paragraph spacing. Start every chapter on a fresh page. Include every active chapter, including title-only chapters, until an explicit exclusion feature is separately specified. |
| Page numbering | Use continuous physical page indices across front matter and chapters; omit the printed numeral on the title page. Include any enabled title/contents pages in totals. Avoid a separate Roman-numeral scheme in release one. |

Typography sizes and spacing above are starting design values, not claims of publishing standards. Validate them using the actual fonts, images, and manuscript fixtures.

## Recommended implementation stack

Use a single React and strict TypeScript application, built with Vite and delivered as static assets. There is no runtime application server, account system, or manuscript upload. Vite provides a React/TypeScript starting point and production asset builds. [Vite guide](https://vite.dev/guide/)

| Concern | Recommendation and purpose |
| --- | --- |
| Manuscript editing | Tiptap/ProseMirror behind a document adapter, using open-source editing capabilities. Explicitly validate conversions because the editor's schema can reject unsupported content. [Schema documentation](https://tiptap.dev/docs/editor/core-concepts/schema) |
| Local persistence | IndexedDB through Dexie inside repository implementations, including binary media. Transaction completion determines whether a save succeeded. [Dexie transactions](https://dexie.org/docs/Dexie/Dexie.transaction()) |
| Validation | A schema validator such as Zod at storage, import, worker-message, and adapter boundaries; keep pure domain types independent of the validator. Verify the chosen version and license before installation. |
| Boards and maps | React Flow as a presentation adapter for both tools, with separate domain models and accessible list/tree alternatives. Its keyboard support is a starting point, not a substitute for app-level accessibility checks. [React Flow accessibility](https://reactflow.dev/learn/advanced-use/accessibility) Ticket 23 implements the idea board with native DOM and SVG instead, adding no dependency, because the board needs only placed cards, lines and dragging ([ADR 0021](adr/0021-idea-board-in-book-snapshot.md)); mind maps may revisit this. Ticket 24 also uses native DOM and SVG for mind maps, with a derived tree layout, an ARIA tree outline and no dependency ([ADR 0023](adr/0023-named-mind-maps-in-book-snapshot.md)). |
| Print generation | Evaluate @react-pdf/renderer for local PDF generation behind a print service. It supports browser blob generation, wrapping, explicit breaks, and document destinations. [Browser generation](https://react-pdf.org/docs/v4/advanced/on-the-fly-rendering), [wrapping](https://react-pdf.org/docs/v4/advanced/page-wrapping), [navigation](https://react-pdf.org/docs/v4/advanced/document-navigation) |
| Fixed-page reading | PDF.js to display the generated PDF and inspect its page count and named destinations. This is a viewer/parser dependency, distinct from the PDF generator. [PDF.js document API](https://mozilla.github.io/pdf.js/api/draft/module-pdfjsLib-PDFDocumentProxy.html) |
| Offline startup | A versioned service worker caches application assets, fonts, editor/viewer workers, and dependencies. Offline support begins after a successful initial load and cache preparation. [Service worker guide](https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API/Using_Service_Workers) |
| Verification | Vitest and Testing Library for domain/application/UI behavior; Playwright for Chrome and Firefox journeys. Add a ZIP codec for backup packages and accessibility tooling after checking licenses and compatibility. [Playwright browser support](https://playwright.dev/docs/browsers) |

Pin compatible versions with a lockfile during foundation work. Check maintenance, licenses, offline operation, bundle impact, and browser compatibility before adding each dependency. No paid editor service, collaboration backend, cloud database, or remote conversion service is required. Do not add a desktop shell yet.

## Print pipeline: one source of pagination

This is the highest technical uncertainty and must be validated early, not postponed until export work.

1. Capture an immutable manuscript revision, print preferences, font versions, and referenced media. Exclude private authoring data before passing content to the renderer.
2. Generate a local PDF in a worker if the selected renderer supports the required worker build. Attach stable chapter destinations and, where practical, block destinations for reading position.
3. Read chapter start pages and total pages from that output. Because chapters always start on a fresh page, each chapter's range ends immediately before the next chapter; the final one ends at the document's final page.
4. Build the optional contents page with reserved space for page numbers, regenerate, and verify destination/page-number stability. Use bounded retries and show a print error if layout does not converge; never export incorrect contents silently.
5. Publish one immutable artifact containing PDF bytes, revision/layout key, total pages, front-matter count, and chapter page ranges. Page mode and PDF download use these same bytes. Progress reads this artifact's counts.
6. On manuscript or print-layout edits, mark old counts stale and schedule a replacement. Coalesce requests and discard outdated results. Export waits for the selected current revision or clearly offers the explicitly labeled previous revision; never silently exports stale content.

Keep the progress label "Estimated print pages" until matching PDF output is available. Before the first successful calculation show "Calculating", not a words-per-page guess. An error must leave writing and scrolling reading usable. Last-known counts must show that they are out of date.

Validate long paragraphs, headings near breaks, widow/orphan behavior, missing glyphs, tall pictures, large captions, many contents entries, and empty chapters. Pictures must fit the printable area without distortion or clipping. Bundle and test font files accepted by the renderer; its font support has specific format constraints. [Font documentation](https://react-pdf.org/fonts)

PDF.js text/annotation layers, keyboard page controls, and a semantic scrolling view are required; do not ship a canvas-only reading experience. PDF tagging/accessibility quality must be evaluated in the initial experiment and recorded honestly. A browser print dialog must not become a second independent pagination engine.

## Progress rules proposed for implementation

- Count manuscript text, internal headings, quotations, and captions using one versioned Unicode-aware function. Exclude book/chapter metadata titles, generated contents, alt text, notes, placeholders, and brainstorming. Test apostrophes, hyphens, punctuation, numerals, non-Latin scripts, and emoji explicitly.
- Attribute committed text changes, including pasted text and undo/redo, to their actual editing date. Preserve operation dates across delayed save retries and midnight. A retried save must not count twice.
- Track per-chapter daily deltas and sum them for book-level daily growth. Reordering, renaming, moving existing content between chapters, and formatting are not new book-level writing.
- Include chapter removal/restoration and chapter recovery deltas in daily net manuscript growth, clearly labeled as structural/recovery adjustments rather than new drafting. For example, deleting a 2,000-word chapter contributes -2,000; restoring it contributes +2,000. Whole-book restore reinstates its recorded history instead of counting the entire book as new work.
- Fix the book's reporting timezone at creation from the author's environment. Store UTC instants and local activity dates. Device timezone changes must not silently rewrite historical totals.
- At the start of each eligible day, calculate ceil(max(0, goal - opening manuscript count) / inclusive remaining calendar days). Hold that day's suggested target steady while its progress changes; recompute after an explicit goal edit.
- Before the start date show when the goal starts. At/above target show completion. After the end date show the remaining words and an action to revise dates; do not divide by zero or invent negative daily targets.
- Show total words, daily net growth, adaptive daily target when enabled, chapter status/word counts/optional targets, per-chapter print pages, front-matter pages, and total print pages. Charts must have tabular equivalents and allow negative values.
- No goal must remain a fully functional state. Word targets are length guidance, never editorial completion. Do not add streaks or projected finish dates until their semantics are separately justified.

## Content protection and recovery

The detailed persistence contracts live in [data-model.md](data-model.md). These are release requirements, not later enhancements.

- Use explicit unsaved, saving, saved, and failed states. Keep the latest buffer on failure, with retry and recovery-download actions. Do not claim that uncommitted keystrokes survive a browser/process crash.
- Serialize writes with expected revisions. Commit chapter content, note-anchor changes, and activity together. Prevent older work and another tab from overwriting newer revisions.
- Provide one editing tab at a time, with transactional revision checks as the final safeguard. Additional tabs may read; takeover must preserve unsaved work instead of silently stealing editing ownership.
- Request persistent browser storage where available, monitor capacity, and provide actionable storage errors. Explain local storage and backup during onboarding/settings. Browser data can be cleared, and persistent storage is not a backup. [Browser storage behavior](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria)
- Proposed recovery policy: checkpoint changed book state every five minutes of active editing, keep the latest 20 automatic points plus one daily point for 30 days, and retain deleted material for 30 days. Pin pre-restore, pre-replacement, and pre-migration safety points until explicit removal. Expose retention rules; never silently evict live content to free space.
- Deduplicate media across recovery points. Reclaim an asset only when live content, trash, retained history, and staging no longer reference it.
- Backups contain the current book, all referenced media, notes, board/maps, goals/history, preferences, trash, and retained recovery points. Provide manual download and a gentle reminder after a day with changes since the last backup.
- Add "Export JSON" and "Import JSON" in book settings, with import also available during onboarding. Transfer manuscript text/formatting, chapter order/statuses/targets, notes and anchors, idea board, named maps, goals/activity, preferences, trash, and retained textual recovery history in one versioned `.json` file. Exclude all picture bytes, thumbnails, and PDF caches; clearly label this option "Pictures not included". Keep the full backup option for transfers that include pictures.
- Preserve picture block identities, positions, captions, alt text, width choices, and source metadata in JSON. Import them as explicitly omitted pictures that can be reattached in the editor, without broken asset references or detaching their notes. Reader/PDF output omits absent images but retains caption text; show a missing-picture summary and recalculate page counts. Exporting JSON never removes pictures from the source book.
- Validate the JSON format/version, references, and size before staging. Preview the incoming book and omitted-picture count. On a fresh computer, import directly into a new active dataset; when a book already exists, use the safe replacement workflow and preserve it first. Failed imports leave current content untouched. A picture-free transfer does not substitute for the full backup required before destructive replacement.
- Before replacing a book, generate a full backup and require the author to select that downloaded package back for validation. A download request alone does not establish a restorable file. Stage the new book and switch the active pointer only after both backup verification and new-book validation succeed.
- Before restoration, preserve current state; validate and stage the incoming package before changing the active book. Interrupted or failed operations leave the original book usable. Never merge two books implicitly.
- Keep the site on a stable origin; moving hosts requires an explicit backup/restore transition. Cache updates must not force reload during unsaved editing, delete book storage, or trigger an unsafe migration.

## Delivery sequence and acceptance gates

Implement in the following dependency order. Each phase includes automated verification and a reviewable working result; none requires parallel agents.

### Phase 0: Validate document and print risks

- Modules: manuscript document adapters, print adapter, PDF viewer spike, storage experiment.
- Use fixtures only: a 50,000-word illustrated book, a 150,000-word stress case, many long chapter titles, mixed scripts, detached notes, and malformed/unknown content.
- Prove editor round trips preserve every supported element and unknown content cannot be silently stripped. Prove note anchors survive representative edits or become explicitly detached.
- Generate PDF locally in Chrome and Firefox; compare reader pages, chapter ranges, contents links, and exported page counts. Check offline fonts/media, text selection, keyboard reading, and memory cleanup.
- Exercise transactional saves, interrupted restore staging, quota failures, and conflicts in actual browser storage.
- Exit: record measured limits, choose compatible library versions, and accept or replace the proposed adapters. A failed experiment must change the plan openly rather than reduce data-integrity or pagination requirements.

### Phase 1: Foundation and durable storage

- Modules: app composition, shared primitives/design tokens, browser platform adapter, repositories, schema validation, migrations, save coordinator, recovery package codec.
- Establish strict TypeScript, formatting, linting/import boundaries, test harnesses, browser projects, coverage gates, and reproducible build scripts.
- Implement atomic active-book creation, revision-aware saving, full-backup and JSON-transfer codecs, validated import/restore staging, asset storage, explicit error states, and offline asset preparation before substantial authoring UI.
- Exit: create a minimal book, change it, restart offline, restore a package, and inject a failed/stale save without corrupting content. Update README with real commands only once they exist.

### Phase 2: Onboarding and chapter organization

- Modules: book setup, chapter application services, author contents UI, goal setup.
- Implement the three templates, previews, editable metadata, optional act groups, chapter create/rename/reorder/trash/restore, statuses, and optional chapter targets.
- Include move-up/down keyboard alternatives and meaningful empty states. Make replacement available only through verified backup and atomic handoff.
- Expose JSON export/import in settings and onboarding, including the import preview, explicit omitted-picture states, and safe replacement path.
- Exit: all templates produce exactly 1/6/9 chapters, empty manuscript text, and private guidance. Restarting onboarding never duplicates a book; moving a chapter preserves its notes and identity.

### Phase 3: Chapter writing, notes, and pictures

- Modules: manuscript/editor adapter, chapter editor UI, notes, media application services.
- Implement semantic formatting, image placeholders/uploads/reordering/captions/alt text, chapter notes, range/picture notes, reattachment, and separate writing preferences.
- Wire reliable saving and activity deltas into every edit. Add dirty-navigation protection, a failed-save recovery path, and a route-level error boundary that leaves recovery actions reachable.
- Exit: write, annotate, insert images, undo/redo, close after saved status, reopen offline, and recover a deleted chapter with complete text/media/notes. Failed persistence retains the in-memory draft.

### Phase 4: Reading, print layout, and PDF

- Modules: reader, print application service/worker, print settings, reader contents, PDF viewer adapter.
- Implement responsive scrolling reading, fixed-page reading, mode switching, remembered position, title/contents options, unified page counts, and PDF download.
- Keep reader preferences separate from print settings. Pending/failed pagination must never block scrolling reading or editing.
- Exit: exported bytes match the paginated reader artifact; chapter counts plus front matter equal total pages. Test all enabled front-matter combinations and picture/typography changes. Verify no private note or brainstorming text enters reader projections or PDF text/metadata.

### Phase 5: Idea board and mind maps

- Modules: brainstorming domain/application/UI and canvas adapter.
- Implement board/list views, card connections/chapter links, named maps/tree views, safe branch reparenting, recovery, and explicit copy-to-board.
- Exit: all pointer operations have keyboard equivalents; a copied node/card can be edited independently; deleting and restoring a subtree preserves descendants and connections; chapter links remain stable after reorder.

### Phase 6: Progress and goal behavior

- Modules: progress domain/application/UI, clock adapter, daily activity queries, print-count query.
- Implement daily and chapter summaries, optional targets, adaptive pace, accessible charts, current/stale/error page counts, and print-layout access from progress.
- Exit: the 800-added/300-removed example yields +500; revisions/notes do not inflate counts; midnight, DST, retries, structural changes, overdue goals, and no-goal states pass controlled-clock tests.

### Phase 7: Release hardening

- Integrate recovery retention, backup reminders, storage-capacity behavior, migration safety copies, worker cleanup, update handling, and accessible error/empty states across every feature.
- Run full Chrome/Firefox journeys and responsive reader checks. Test production builds offline with bundled fonts, images, worker scripts, and previously unopened reading routes.
- Measure typing responsiveness while pagination runs, startup/reopen time, image memory, and backup size using the phase-0 fixtures. Fix measured bottlenecks before adding optimization abstractions.
- Update README, ARCHITECTURE.md, data-model.md, and accepted ADRs. Produce a manual recovery checklist and document any actual limits. No unresolved content-loss or PDF-consistency defect is releasable.

### Later: Windows desktop port

- Reuse domain rules, application services, UI, and print pipeline. Select a desktop shell only when this work is commissioned.
- Implement native persistence/file/download adapters and reuse repository contract tests. Import the same versioned book backup; do not assume browser storage transfers automatically.
- Add native backup destinations, installer/update testing, and Windows lifecycle tests. A browser wrapper alone is not proof that native storage, migrations, and recovery are complete.

## Verification and definition of done

| Layer | Required evidence |
| --- | --- |
| Domain | Document transforms, word counts, goal/date rules, chapter ordering, anchor handling, graph/tree operations, validation, and migration fixtures. |
| Integration | Actual serialization round trips; atomic content/notes/activity saves; asset references; backup checksums; staged restoration; unknown schema preservation; stale revisions and save retries; PDF destination/page-range agreement. |
| JSON transfer | Export on one browser profile and import into a clean profile, including Chrome-to-Firefox and the reverse. Verify text/formatting, stable IDs, notes, board/maps, history, and settings; no picture bytes or stale PDF caches; retained picture metadata and note attachments; original images unchanged; invalid/truncated/future-version files and failed replacement leave the active book intact. |
| Browser | Template to writing to offline reopen; formatted text and pictures in both reader modes; notes omitted; keyboard reorder; board/map creation and copy; goals/progress; PDF download; full restore; failed writes and simultaneous tabs. |
| Visual/accessibility | Reader at selected mobile breakpoints; long words/titles; focus order; text scaling; contrast; reduced motion; keyboard-only editing/navigation; text and annotation layers; printed page clipping and image/caption placement. |
| Release | Formatter, lint, TypeScript checking, relevant tests, complete browser suite, coverage, and production build executed successfully. Minimum 80% handwritten line coverage and 90% for critical domain/persistence, with meaningful branch assertions. |

Use deterministic fixtures and clocks. Browser IndexedDB integration tests must complement any in-memory test doubles. Treat screenshots as layout checks, not substitutes for content assertions. Inspect PDF text and render representative PDF pages as part of implementation verification.

No application tests, browser tests, or production build have run during this planning task: the repository has no implementation or test harness yet. The technical experiments above are planned acceptance gates, not completed validation.

## Architectural decisions to record after validation

Two proposed choices warrant short ADRs if adopted: an editor-independent manuscript format despite conversion cost, and generating a shared PDF artifact for fixed-page reading/counts/export despite worker and rendering cost. These involve meaningful future migration costs and non-obvious trade-offs. Do not mark either accepted before phase 0 provides evidence. Ordinary library selections and visual defaults do not need separate ADRs.

## Existing project material

- AGENTS.md defines architecture, persistence, testing, and delivery standards.
- GLOSSARY.md records agreed domain vocabulary.
- reference/ contains a design-system reference and five static screen references.
- There is no application implementation or test harness yet.
