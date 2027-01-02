# The Novel Way architecture

## Current browser architecture

The bookshelf at `/` lists local library entries. Each book page captures
one entry ID at startup. Tabs can edit different entries concurrently, and
only one tab controls a given entry at a time. The setup page creates an
entry without replacing another one. Each entry owns its history, editing
control and presentation settings, even when copies share a portable book ID.

The production build caches the shelf, setup, Trash, all four book views
and their assets together. Before installing or activating an update, the
worker checks the stored version envelopes. A plain chapter, one with
footnotes and one with cited sources can use different supported document
versions in the same book. The worker never upgrades stored content.
See [release verification](docs/reviews/bookshelf-release.md).

## Implementation history

Version numbers below describe the changes at each step. The
[data model](docs/data-model.md) lists the current contracts.

Beta reading ticket 08 adds manual approval. `GeneralAdmission` uses the
existing browser identity to submit and check a private request. Only an
author's approval creates a reader. `SharingRounds` loads pending requests
on demand for one round and saves decisions under its book's grant. See
[ADR 0051](docs/adr/0051-access-requests.md).

Beta reading ticket 07 adds general links. Authors manage them through
`SharingRounds`. The reader page uses a `GeneralInvitationService` and a
separate `GeneralReaderStore` to join or recognize the returning browser.
Only an individual credential opens the existing reader. A conditional D1
insert enforces the invitation limit. See
[ADR 0050](docs/adr/0050-general-links.md).

Beta reading ticket 06 adds closing dates and reopening. The feature's
pure `roundAt` decides, for the service and the app alike, whether a round
is open at a moment. The service applies it on every read, on its own
clock, so a deadline needs no scheduled job. `service/worker/service.ts`
builds the worker from a clock. The deployed entry, `worker/index.ts`,
passes the real one, and tests run `service/tests/clock-worker.ts`, whose
clock they can stop. Deadline changes and reopening are conditional
updates against what the author saw. See
[ADR 0049](docs/adr/0049-round-deadlines.md).

Beta reading ticket 05 adds personal links. The dashboard creates an
invitation through `SharingRounds`. The dedicated `/beta-reader.html`
entry point mounts `mountPersonalReader` with a link-bound service and a
local reading store. It never opens a book repository. The app reuses
the scrolling reader's chapter, marker, settings and position controls.
Each service request resolves a named reader and an open, published
version before serving its content. See
[ADR 0047](docs/adr/0047-personal-links.md).

Beta reading ticket 04 publishes and closes rounds. The feature's
`planUpload` turns a confirmed prepared copy into content-addressed parts
and a manifest. `SharingRounds` creates, uploads, publishes, closes and
discards rounds, and reads their copies back, through a `RoundService` port
whose adapter is `HttpRoundService`. The dashboard, confirmation and
published-copy viewer are `round-dashboard-view`, `round-publish-view` and
`published-copy-view`, coordinated by `round-sharing-view`. The published
copy renders with the same preview as the draft. The service stores chapters
in D1 and pictures in KV, scoped to their round. See
[ADR 0046](docs/adr/0046-publish-and-close-rounds.md).

Beta reading ticket 03 adds author access to an optional sharing service in
`service/`, a Worker outside `src/`. Its request and response shapes live in
the beta-reading feature's dependency-free `sharing-contract` module. The
feature's `SharingAccess` holds the access rules behind two ports. Its
browser adapters are `BrowserSharingStore`, a separate
`the-novel-way-sharing` database that no backup, transfer or diagnostic
reads, and `HttpSharingService`. The beta reading page mounts the sharing
panel only when the build sets `VITE_SHARING_SERVICE_URL`; otherwise nothing
can contact a service. See
[ADR 0045](docs/adr/0045-author-access-and-recovery.md).

Beta reading ticket 02 adds the beta-reading feature and
`/beta-reading.html`. The page opens from the reader bar's **Share with beta
readers** and the writing navigation's **Beta Reading**, both bound to the
selected entry. The page holds pure selection rules (`round-selection`) and
the prepared copy (`prepared-round`). The copy narrows the reader feature's
`readerBook` projection to the chosen chapters and the stored pictures they
show. The preview reuses the reader's `renderChapter` and the shared
`reader-content.css`. The draft is page state only: the page loads the book
read-only, never claims editing control and sends nothing. See
[ADR 0043](docs/adr/0043-local-round-preview.md).

Bookshelf ticket 11 adds permanent removal. The library feature holds the
30-day retention rule and the confirmation dialog; `BrowserBookTrash.remove`
rechecks eligibility and editing control in one transaction, then
`removeEntryData` deletes only the rows the entry owns. It never deletes
picture files; storage cleanup's reference scan stays the only reclaimer.
`BookContext` throws `BookMissingError` for a selected entry whose row is gone.
See [ADR 0036](docs/adr/0036-permanent-book-removal.md).

Bookshelf ticket 10 adds book Trash. `BookContext` refuses trashed entries
with `BookInTrashError` unless a Trash command or catalog rebuild opts in, so
every authoring, reading and recovery adapter is fenced by one check.
`BrowserBookTrash` changes only the entry payload and its editing control, in
one transaction. The library feature holds the pure rules, the card menu and
the `/trash.html` view. See [ADR 0035](docs/adr/0035-book-trash.md).

Citation ticket 02 adds inline footnotes to the manuscript feature: the
canonical marker run, document version 2, editor commands and a numbered
node view. The book feature's footnote dialog reads and edits them through
the editor session, so every change is an undoable editor transaction. See
[ADR 0038](docs/adr/0038-inline-footnotes.md).

Citation ticket 03 adds citation references: an inline run that stores
only a citation ID and shares the footnote marker, numbering and commands
in the manuscript feature. The book feature's marker controls route an
opened marker to the footnote dialog or the citation reference dialog.
The citation reference dialog reads current details from the book and
shows them with the citations feature's shared details view. The book
feature also refuses to delete cited citations and restores cited
citations during chapter recovery. See
[ADR 0039](docs/adr/0039-citation-references.md).

Citation ticket 04 adds marker styles. The manuscript feature's pure
`markerLabel` turns a marker's position in its chapter into a number or a
symbol. The marker plugin holds the book's style outside the document and
its history. The book stores the style as a setting and offers the switch in
Book details; the rich writing view passes it to the editor on each render.
See [ADR 0040](docs/adr/0040-marker-styles.md).

Citation ticket 05 shows markers in the scrolling reader. The reader
projection labels each marker with the manuscript feature's `markerLabel`
and copies only the reader-facing fields of the sources chapters cite.
Marker labels are excluded from reading offsets. The reader's marker
dialog uses the citations feature's shared details view, and a separate
navigation module returns focus and scroll to the opening occurrence. See
[ADR 0041](docs/adr/0041-reader-markers.md).

Citation ticket 06 prints markers and their entries in the PDF, which fixed
pages also show. The print feature's `printManuscript` builds each chapter's
entries from the manuscript feature's `markerLabel` and the book's cited
sources. In the worker, chapter pages use React-PDF's page template, which
reserves room for each page's entries. Pure modules break entry text into
measured lines (`note-lines`) and plan entries onto pages (`note-plan`) from
marker positions that PDF.js reads back after each pass. `settleLayout` repeats
passes until the plan and contents page numbers stop changing. See
[ADR 0042](docs/adr/0042-pdf-footnotes.md).

Citation ticket 01 adds the citations feature: a pure source model,
validation and commands, plus the Citations and references view. The book
feature attaches the collection to the snapshot and mounts the view inside
the writing workspace, sharing its session, editing control and autosave.
See [ADR 0037](docs/adr/0037-book-citations.md).

Book settings hold the optional cover reference. The existing writing session
queues changes and the catalog caches the asset ID on commit. The bookshelf
uses the picture display port and keeps cards while filtering. See
[ADR 0034](docs/adr/0034-book-covers.md).

The library import dialog previews validated snapshots through an application
port. BrowserNovelImport adds an independent entry without editing an existing
head. See [ADR 0033](docs/adr/0033-additive-import.md).

Bookshelf ticket 06 adds a header search. `filterShelf` in the library
feature filters loaded catalog summaries by title or author without storage
access. The shelf refreshes through the writing change channel and skips
unchanged results. See [ADR 0032](docs/adr/0032-bookshelf-search.md).

Bookshelf ticket 05 adds a dedicated setup page that shares the writing
shell and starting form. Creation binds the workspace after commit. Chapter
edits carry their original chapter ID through the save queue. See
[ADR 0031](docs/adr/0031-additive-creation.md).

Bookshelf ticket 04 makes the library the root page. The app route guard
requires explicit entry selection except for first setup. The browser adapter
validates catalog metadata without fetching manuscripts for summarized cards.
See [ADR 0030](docs/adr/0030-bookshelf.md).

Bookshelf ticket 03 captures the writing, reader, print and progress route's
`entry` parameter at startup. The app binds navigation links and gives each
read-only page the same selection for loading and notifications. Fixed pages
and lazy progress counts use that selection throughout PDF generation.
`PresentationStore` resolves reading state and print layout separately from
authoring data. See [ADR 0029](docs/adr/0029-entry-bound-book-views.md).

Bookshelf ticket 02 binds writing, pictures, checkpoints and backup/restore
adapters to fixed local library entries through `BookContext`. Associations
scope history and stages; earlier replaced books remain separately accessible
as legacy recovery. Saves and activation update validated catalog summaries
atomically, and backup reminders are keyed by entry. Compatibility selection
remains for older storage tools and migration tests. See
[ADR 0028](docs/adr/0028-entry-bound-authoring-and-recovery.md).

Ticket 27 adds a read-only-to-upgrade flow for older stored books. Recovery's
`upgradeStoredBook` reuses the verified safety/stage/activate boundary, preserving
the exact original schema. Browser durability and diagnostic adapters stay
outside the domain. The offline worker checks stored version compatibility and
re-verifies assets before cache cleanup. No schema versions change. See
[ADR 0025](docs/adr/0025-storage-upgrades-and-compatible-cache-updates.md).

Beta reading ticket 01 tests whether an optional hosted service for beta
reading can run on Cloudflare's Free plan. The prototype in
`experiments/beta-pilot/` is outside `src/`. The app does not import it, and
local writing, reading, export, backup and transfer never depend on it. See
[ADR 0044](docs/adr/0044-free-tier-pilot.md) and the
[pilot experiment](docs/experiments/beta-pilot.md).

The original experiments exercised editor, PDF and browser storage boundaries.
See [measured evidence and limits](docs/experiments/phase-0.md) and the
[implementation plan](docs/implementation-plan.md).

## Shape and priorities

Ticket 04 implements the first writing slice at `/writing.html`: pure book/count rules, an injected save-session application boundary, DOM presentation, and an IndexedDB adapter. `src/features/manuscript/content.ts` is the public editor-independent domain contract; `src/features/book/index.ts` exposes writing commands and presentation. Domain/application files do not import React, editor libraries, or browser storage. ESLint and `scripts/check-boundaries.mjs` enforce imports and runtime cycles. See [the first-chapter persistence decision](docs/adr/0003-first-chapter-persistence.md).

Ticket 05 adds `EditingWorkspace` over an injected controlled repository, ownership-aware save sessions, guarded navigation/dialogs and an editor presentation boundary. Browser adapters own lifecycle events and notification/polling behavior. Ownership is fenced by a per-page ID and generation inside every write transaction; notification delivery never authorizes a save. See [the editing-control decision](docs/adr/0004-fenced-editing-control.md). Control ends when its page is gone: each writing page holds a Web Lock through `platform/browser/owner-presence.ts`, and the workspace and Trash consult the `OwnerPresence` port before fenced claims. See [ADR 0053](docs/adr/0053-editing-control-follows-the-page.md). A second lock per page names its book; the `BookTabs` port reads it so the editing tab offers release only while another tab has the book open ([ADR 0060](docs/adr/0060-release-only-when-another-tab-is-open.md)).

Ticket 11 connects the validated manuscript editor to the production writing
session through `editDocument`, preserving the canonical content boundary and
fenced save queue. `rich-writing-view` owns editor lifecycle, formatting and
history, and `paste-view` the note after a paste; the writing view owns draft
recovery and autosave. `manuscript/paste.ts` reads pasted HTML, keeping the
formatting the manuscript supports and naming what it leaves out
([ADR 0057](docs/adr/0057-paste-keeps-supported-formatting.md)).
Writing preferences live in book schema 5 separately from manuscript content,
reader and print inputs. Existing schema 1–4 snapshots normalize in memory;
loading never rewrites source records. See [the formatted-writing decision](docs/adr/0010-formatted-writing-and-preferences.md).

Autosave (`book/autosave.ts`) keeps saving after a failure: on the next
change and on a growing backoff, never for read-only tabs or conflicts. The
writing view renders save status and recovery actions in one save bar that
stays in view (`book/save-bar-view.ts`). The session maps storage errors to
recovery steps before publishing them to any view (`book/save-failure.ts`).
One live region announces saving, failure and recovery for prose and notes.
Routine success stays visible without a second announcement.
`shared/ui/dialog-guard.ts` keeps
dialogs with entered text open on Escape. See
[ADR 0052](docs/adr/0052-save-recovery-on-the-writing-page.md).

Book pages re-render every two seconds to notice changes from other tabs
(`platform/browser/writing-signals.ts`). Screen readers announce every
rewrite of a live region, even with the same words, so views write announced
text through `shared/ui/live-text.ts`, which writes only when the text
changes. `tests/browser/live-regions.spec.ts` checks that idle pages stay
quiet.

Chapter undo history belongs to the writing page. It retains up to ten
inactive editor sessions and checks their documents before reusing them.
See [ADR 0056](docs/adr/0056-chapter-undo-history.md).

The conflict view compares the active chapter with the same chapter ID in
the committed snapshot. It never merges or writes either version.
`book/chapter-comparison.ts` uses jsdiff to align words, punctuation and
spacing with their emphasis. It bounds the search at 1,000 token edits so
an extensive rewrite can still be recovered with both sides marked in full.
Clipboard text comes from the draft’s canonical prose, independent of the
comparison markup. The existing recovery download retains the full draft.

The writing page opens on the chapter: `book/writing-page-markup.ts` fixes
the order (skip link, header, save bar, chapter, then the book's details), and
`book/chapter-switcher-view.ts` puts the switcher beside the chapter title.
`book/chapter-list-view.ts` renders the chapter order in Organize
chapters: a row opens its chapter through the switcher's `choose`, which
settles pending forms first as choosing from the switcher does, and shows the
chapter's status and canonical word count. With no chapters,
`book/empty-manuscript-view.ts` takes the text's place and offers a new
chapter or the trash.
`book/place-memory.ts` restores the cursor and scroll position in the last
edited chapter through the `WritingPlaces` port; the browser adapter
`platform/browser/writing-place-store.ts` keeps it in local storage, per
device and outside the book. See
[ADR 0054](docs/adr/0054-writing-page-opens-on-the-chapter.md).
`book/focus-mode.ts` hides the page around the text (`data-focus="on"`)
and `book/goal-line-view.ts` shows today's words above it, using the goal
rules in `book/writing-goal.ts`. Both choices live in `book/view-choices.ts`
behind the `ViewChoiceStore` port; `platform/browser/view-choice-store.ts`
keeps them in local storage, per device. See
[ADR 0061](docs/adr/0061-focus-mode-and-goal-line.md).
The formatting toolbar in `book/rich-writing-view.ts` holds four named groups
(text style, history, block type, insert). `manuscript/typing-room.ts` keeps
three lines of space below the caret after a typed change, never after a
click, so the pointer does not scroll the page. See
[ADR 0062](docs/adr/0062-toolbar-groups-and-typing-room.md).

Ticket 12 attaches notes to passages in book schema 6. The manuscript adapter
maps range anchors through each editor transaction, refreshes their private
excerpt/context and detaches anchors whose text is gone. Anchors placed after an
edit survive undoing it, via adapter-only placement stamps. The writing session
commits prose, mapped anchors and activity as one snapshot. The notes feature
owns the anchor contract, canonical reconciliation, explicit reattachment and
the passage controls in the notes panel. See [the passage note decision](docs/adr/0011-passage-note-attachments.md). The editor marks attached passages with view-only decorations (`manuscript/note-marks.ts`), so marks never reach the stored document, reader or exports ([ADR 0059](docs/adr/0059-passage-notes-stay-beside-the-text.md)).

Ticket 13 places pictures and placeholders in book schema 7. The media
feature owns format inspection, asset metadata, hashes and the `PictureLibrary`
port; the browser adapter decodes, derives and stores immutable assets in
database version 4 before the manuscript refers to them, and every save checks
those references in its transaction. The manuscript adapter owns picture
commands and the picture node view; the book feature owns the Pictures panel
and upload dialog; notes add picture anchors keyed by block ID. Full backups
(format 2) carry and verify picture bytes. See [the picture decision](docs/adr/0012-manuscript-pictures.md).

Ticket 14's verified replacement workflow remains available for transfer
safety checks. The bookshelf supersedes replacement for new novels.

Ticket 15 adds the JSON book transfer in book schema 8. Picture blocks carry
either a stored `assetId` or explicit `omitted` source details. The recovery
feature owns the pure transfer codec (`transfer-codec`), picture omission,
summary, history reconciliation and `importTransfer` (`book-transfer`), plus
the "Book transfer" panel. Export reads the same validated snapshot as full
backups. Import stages through the existing repository: with `expected: null`
into an empty installation, or through the verified "Transfer backup check"
handoff over an existing book. The manuscript adapter renders omitted
pictures distinctly, and the Pictures panel reattaches files without changing
block identity. See [the JSON transfer decision](docs/adr/0014-json-book-transfer.md).

Ticket 16 adds the reader feature and `/reader.html`. `readerBook` narrows
the book's `manuscriptProjection` to reader-facing blocks; omitted pictures
become captions. The scrolling reader view renders it as DOM text, resolves
semantic positions (`resolvePosition`) and remembers reading state through an
injected `ReadingStore`. The browser adapter keeps that state in the
`reading` store, keyed by entry and portable book ID outside the book snapshot,
so the reader only loads the book and never claims editing control. Recovery
composes reading state into full backups (format 3) and transfers (format
2). Shared design tokens live in `src/shared/ui/tokens.css`. See [the reader
decision](docs/adr/0015-scrolling-reader-and-reading-state.md).

Ticket 17 adds `/print.html` and the production print feature. `printManuscript`
narrows the book's `manuscriptProjection` to print-facing blocks, and
`buildPrintInput` adds the print-only layout and exactly the used pictures.
`printKey` hashes every input. `generatePdf` renders in a worker and returns an
immutable `PrintArtifact` (bytes, page total, front-matter pages, chapter
ranges from named destinations). `PrintService` coalesces, supersedes,
cancels and retries generation and publishes only results for the current
key; the previous artifact stays available, labeled with its saved revision.
`PrintWorkspace` loads the book read-only and the layout through an injected
`PrintLayoutStore`, kept in the `print` store, keyed by entry and portable
book ID. The feature's `content` entry exposes the layout schema and store
contract without the renderer, so recovery (backup format 4, transfer format
3) and platform adapters do not bundle PDF code. See [the print
decision](docs/adr/0016-print-layout-and-pdf-artifacts.md).

Ticket 18 adds optional front matter. The layout's `frontMatter` flags choose
a title page and a generated contents; `render-front-matter.tsx` draws them
from the same print manuscript. `settlePages` (pure, in `print-passes.ts`)
repeats layout until the contents' printed numbers equal the chapter
destinations measured from the PDF, within three passes, and
`checkFrontMatter` checks the settled page count. See [the front matter
decision](docs/adr/0017-optional-front-matter.md).

The application is a local-first modular monolith with one active book per tab. TypeScript domain rules describe the book independently of presentation, the editor, storage, and PDF libraries. Static hosting distributes application assets only. Core writing, recovery, and print generation run locally after offline preparation.

The browser implementation targets Chrome and Firefox. A future Windows application could replace platform integrations while retaining domain rules and application workflows. There is no server-side manuscript store, synchronization service or account system.

Ticket 10 adds pure validated chapter commands and a committed-snapshot transition validator, shared by the existing fenced repository. Structural changes, trash, private note relationships and labeled activity commit in the same snapshot transaction. Chapter organization presentation calls the session and preserves unprocessed form drafts through existing recovery guards. Book schema 4 permits an empty manuscript; legacy normalization remains non-destructive. See [the chapter recovery decision](docs/adr/0009-chapter-organization-and-trash.md). Moves keep acts contiguous and new chapters follow the current one in its act (`book/chapter-acts.ts`, [ADR 0055](docs/adr/0055-chapter-moves-keep-acts-together.md)).
The idea board and mind maps are on the Planning page (`book/planning-page.ts`), which replaces the writing page in place as Citations does, sharing the session, editing control and autosave. The `#planning` fragment reopens it. See [ADR 0065](docs/adr/0065-planning-page.md).

The Book backup card offers one backup action, **Back up this book**. Transfer, the transfer backup check and legacy recovery sit in its collapsed **More download options** area; the app mounts the transfer views into the backup view's `moreDownloads` slot. See [ADR 0064](docs/adr/0064-one-backup-action.md).

Book details, the writing goal and chapter details save as typed: `book/form-drafts.ts` compares entries with the stored book and decides whether to apply them, treat them as no change, or keep them waiting with a named problem. The save bar names waiting forms. Only chapter details hold chapter changes. See [ADR 0063](docs/adr/0063-page-forms-save-as-typed.md).

## Organization

Ticket 09 adds validated starting templates, metadata editing, a nullable writing goal and one-level act groups in book schema 3. The first chapter and ordered remaining chapters have one canonical representation exposed by `orderedChapters`. The existing fenced session saves all chapters and guidance in one snapshot; temporary onboarding drafts use an injected session-storage adapter. Existing books never enter onboarding. See [the onboarding decision](docs/adr/0008-starting-template-onboarding.md).

Ticket 08 adds the notes feature's strict chapter-note contract and injected presentation. Note commands share the book's fenced save queue and atomic snapshot transaction, with schema-version-one compatibility and explicit manuscript-only projections. Full backups and offline journeys include notes. See [the private chapter notes decision](docs/adr/0007-private-chapter-notes.md).

Ticket 06 adds the recovery feature's validated portable snapshot/ZIP codec and injected backup presentation, plus browser file and staged-restore adapters. Production database version 3 adds an active dataset pointer, pinned recovery copies and durable staging without rewriting existing book content. Restore fences prior writers and retains both the old book and interrupted candidates. See [the backup and restore decision](docs/adr/0005-portable-backups-and-staged-restore.md) for the implemented subset, limits and preservation protocol.

The library feature owns the shelf, search, imports and book Trash.
`src/platform/browser/library-records.ts` handles registration and associations
for database upgrades and writes. `BrowserBookLibrary` lists summaries and
rebuilds missing ones from their own datasets. The migrated entry keeps its
`"active"` storage key. Only an explicit entry selects a book page. See
[ADR 0027](docs/adr/0027-local-library-entries.md).

```text
src/
  app/                     # Composition, routes, cross-feature workflows
  features/
    book/                  # Metadata, onboarding, templates, chapter order/groups
    citations/             # Source records and reader-facing source details
    manuscript/            # Canonical chapter documents, transforms, editing
    notes/                 # Chapter/range/picture notes and anchor state
    media/                 # Assets, validation, derivatives, reference queries
    brainstorming/         # Idea board and independent named mind maps
    reader/                # Scrolling and fixed-page reading, reading position
    print/                 # Print projection, layout requests, PDF artifacts
    progress/              # Word counts, activity, goals, chapter summaries
    recovery/              # Backups, JSON transfer, restore points and trash
    library/               # Local library entries and record associations
    beta-reading/          # Beta reading rounds, invitations and reading a shared copy
  platform/
    browser/               # IndexedDB adapters, files, workers, lifecycle
  shared/
    ui/                    # Domain-neutral controls and design tokens
    primitives/            # IDs, result types, clock interfaces
tests/
  unit/
  browser/                 # Real persistence, browser journeys and offline checks
```

Inside a feature, use `domain/`, `application/`, `ui/`, and an adapter directory only when actual complexity warrants them. Its `index.ts` exposes intentional types, queries, and commands. Avoid empty scaffolding or a class for each operation.

## Layer and dependency rules

| Layer | Responsibilities | Allowed dependencies |
| --- | --- | --- |
| Domain | Validated entities, transformations, invariants, calculations | Pure shared primitives and intentional public domain contracts |
| Application | Commands, orchestration, save/recovery policy, repository contracts | Domain and injected ports; never concrete browser APIs |
| UI | Rendering, interaction, hooks, route state | Public application APIs and presentation adapters |
| Infrastructure/adapters | Database, file access, codecs, editor conversion, PDF generation | Public contracts they implement and third-party libraries |
| App composition | Dependency wiring, routes, cross-feature atomic workflows | Public feature APIs and platform implementations |

UI components never call IndexedDB or the filesystem. Editor transaction events become application commands through the manuscript adapter. Canvas events become board/map commands through the brainstorming adapter. Renderer-specific structures are not persisted as domain entities.

Shared modules must not import feature modules. Infrastructure is not a catch-all shared domain layer. Enforce feature public imports and forbidden dependencies using lint rules. Dependency cycles fail validation.

Book and manuscript are upstream capabilities. Notes and brainstorming reference stable chapter/block IDs; progress consumes public manuscript/book change data. Print consumes the reader-facing manuscript projection. Reader consumes manuscript and print APIs; progress reads print artifact counts. Print never imports reader or progress. Beta reading consumes the book and reader APIs, and nothing imports it. Recovery composes public snapshots; features do not import recovery internals.

For an edit affecting manuscript, note anchors, and activity, the app workflow prepares validated changes and commits them using one injected transaction boundary. Database adapters share that transaction. Successive unrelated repository writes cannot guarantee atomicity.

## Canonical content and projections

Persist the versioned domain document described in [data-model.md](docs/data-model.md). It contains semantic content and stable identities, not HTML or raw editor JSON. Explicit adapters convert between canonical content and the editor's supported schema.

Editor load/save round trips must be lossless for supported elements. Unknown versions/elements preserve their original payload and enter a recovery/read-only state; they must not pass through a schema that silently strips them.

Create a reader-facing projection that contains only manuscript content and reader-facing metadata. Notes, brainstorming, note anchors, planning prompts, and author status information never enter it. Both scrolling HTML and print rendering consume this projection.

```mermaid
flowchart LR
  Editor[Chapter editor] --> Adapter[Validated editor adapter]
  Adapter --> Commands[Application commands]
  Commands --> Store[Transactional local repositories]
  Store --> Document[Canonical manuscript]
  Document --> Projection[Reader-facing projection]
  Projection --> Scroll[Scrolling reader]
  Projection --> Print[Print generator]
  Print --> Artifact[PDF and chapter page ranges]
  Artifact --> Pages[Paginated reader]
  Artifact --> Export[PDF download]
  Artifact --> Counts[Progress page counts]
```

The diagram shows data flow, not permission to import another feature's internals. Repository results pass validation before application use.

## Platform contracts

Keep interfaces narrow and tied to use cases:

- Book/unit-of-work repositories: load a validated snapshot, read revision, and atomically commit expected-revision changes.
- Media store: persist/read blobs, inspect referenced assets, and release unreferenced derivatives safely.
- File gateway: choose a backup/JSON transfer/image, return a downloadable package/JSON/PDF, and report supported operations. Browser downloads are not assumed to prove durable external backup storage. Features name the file (`book/book-file-names.ts` for backups and recovery copies: the title, made safe for file systems, and the book's writing day); the gateway only saves it.
- Clock: UTC instant and calendar-day calculations for a chosen reporting timezone.
- Print service: request an artifact for an immutable content/layout key, report progress/failure, and cancel or supersede requests.
- Lifecycle/capacity adapter: startup, offline preparation, storage status, and safe update coordination.

Prefer ordinary functions and constructor/factory injection. Test repository behavior through a shared contract suite that the future desktop adapter must also satisfy.

## Save and read behavior

The live buffer is updated immediately and scheduled for persistence. Serialize commits; coalesce superseded queued states only when this preserves activity attribution and note-anchor correctness. A committed revision never overwrites a newer revision. "Saved" means the latest known edit has committed, not that a request was queued.

Use an editing-owner mechanism for tabs and verify expected revisions inside every write transaction. Read-only secondary tabs refresh on revision notifications. Notifications are hints, not the source of consistency. Conflict handling preserves both the saved revision and the losing in-memory work for explicit recovery.

Keep PDF generation out of the save transaction and off the typing path. Its inputs are immutable; old generation results cannot replace current artifacts. Scrolling reading and editing continue when print generation fails.

Feature error boundaries preserve navigation and recovery controls. Show actionable errors without manuscript dumps in logs. Content references are validated before rendering, and external pasted data is treated as input rather than trusted executable markup.

## State and styling

Use local component state for temporary UI, feature-level hooks for active operations, and query/subscription APIs for committed data. Do not duplicate computed word/page totals as independent mutable truth. The editor buffer and its save status are deliberately separate from the committed snapshot.

Centralize palette, typography, spacing, focus, and motion tokens. Keep writing/scrolling preferences independent of print preferences. Print-only layout changes create a new print artifact; they never rewrite manuscript text. Author-only note/card styling never leaks into exported content.

## Offline distribution and future desktop work

Ticket 07 implements complete-build asset manifests, integrity-checked versioned service-worker caches, independent offline preparation status and retry controls, and waiting updates that never reload existing tabs. Book storage is outside this boundary. See [the offline asset decision](docs/adr/0006-versioned-offline-assets.md). Production offline journeys include browser restarts with the server stopped; later routes and resources must extend those journeys.

Bundle fonts, icons, codecs, workers, and required rendering assets. Cache application versions deliberately; offer safe updates after saving rather than forcing reload mid-session. Database migrations and asset-cache version changes are separate operations.

A stable browser origin matters to local data continuity. Hosting changes require a planned backup-transfer path. Hosts must serve every built file at its exact path. The root `wrangler.jsonc` and `hosting/worker.ts` do this on Cloudflare, outside `src/` (see [the app hosting decision](docs/adr/0048-app-hosting.md)). Desktop migration uses the portable book backup instead of relying on access to another application's browser profile.

Offer a versioned JSON transfer alongside the full backup for moving non-image authoring content between computers. Both codecs use the same validated snapshot and staged replacement services; JSON marks pictures as intentionally omitted while preserving their metadata and note anchors. Keep both formats platform-independent for the future Windows port.

No desktop-specific dependency is required now. When porting, choose a shell, provide native adapters, and verify Windows shutdown/update/filesystem behavior. Portability reduces duplicated work; it does not eliminate those checks.

## Verification and decision records

Apply AGENTS.md coverage and release checks. Focus contract tests on persistence, document conversion, note transformations, migrations, media references, recovery, and shared pagination. Validate both supported browsers with actual storage and PDF artifacts, not only mocks.

The print and editor adapters remain conditional on the early experiments in the implementation plan. Record short accepted ADRs only after evidence supports the editor-independent schema and shared-PDF approach. This planning document does not claim those experiments have passed.


## Fixed-page reading (ticket 19)

The reader composes the scrolling presentation with the print service and a
PDF.js viewer of the current immutable artifact. Download and viewer receive
the same bytes; scale never changes pagination. Reader state stores an optional
artifact key and physical page index beside the semantic place. New artifacts
resolve semantic identity before selecting a page. Viewer workers, observers
and layers are released on mode changes and supersession. See
[ADR 0018](docs/adr/0018-fixed-page-reader.md) for block-level fallback precision
and offline assets.

## Writing progress (ticket 20)

The progress feature derives counts and daily/per-chapter growth from a
validated saved book. Its pure projection uses the shared versioned manuscript
counter and existing edit-time activity, with structural adjustments separated
from text changes. The read-only page consumes an injected load/clock port;
app composition wires browser storage and change notifications. Charts have
complete tabular equivalents, and no derived progress is persisted. See
[ADR 0019](docs/adr/0019-derived-writing-progress.md).

## Adaptive writing goals (ticket 21)

The book feature exposes pure `goalSummary`/`goalMessage` queries and the
session's `updateGoal` command. Goal edits share the fenced save queue and
record a same-day baseline in book schema 10; ordinary daily suggestions derive
from canonical counts and dated activity. Writing controls preserve raw drafts
through navigation and recovery guards. Progress consumes the public query
without taking editing control. Backup and transfer codecs preserve the baseline
and admit older books without rewriting them. See
[ADR 0022](docs/adr/0022-adaptive-writing-goals.md).

## Print page counts in progress (ticket 22)

Progress shows chapter, front-matter and total pages from the same
`PrintService` artifact as printing and fixed pages. It never estimates from
words. App composition loads the print service lazily behind
`PrintPagesPorts`; progress imports print types only. The pure
`printPagesState` gives calculating, current, out-of-date and failed states,
and current requires the artifact's revision to match the words shown. See
[ADR 0022](docs/adr/0020-progress-print-page-counts.md).

## Idea board (ticket 23)

The brainstorming feature owns the idea board: model and schema
(`idea-board.ts`), immutable commands (`board-commands.ts`), trash rules
(`board-trash.ts`) and the committed-snapshot check (`board-transition.ts`),
exposed to the book feature through `brainstorming/content.ts`. The board is
the `ideaBoard` field introduced in book schema 9 (retained in schema 10) and is saved by the existing session
queue and fenced transaction; `validateWritingTransition` calls the board
check. The view (`brainstorming/index.ts`) has board and list presentations,
card, connection and trash panels, and receives a read port and command
callback from `writing-view`; it never imports the book feature or storage.
The spatial board is native DOM with an SVG overlay. See
[ADR 0021](docs/adr/0021-idea-board-in-book-snapshot.md).

## Named mind maps (ticket 24)

The brainstorming feature also owns mind maps: the model, schema and tree
validation (`mind-map.ts`), commands (`mind-map-commands.ts`), branch
operations (`mind-map-nodes.ts`) and the committed-snapshot check
(`mind-map-transition.ts`). Like the board's check, the transition check uses
the shared `trash-preservation.ts`. These are exposed through
`brainstorming/content.ts`. The maps are the `mindMaps` field of book schema
11. `WritingSession.changeMindMaps` (via `book/mind-map-change.ts`) queues
commands on the existing save queue, and `validateWritingTransition` calls the
map check. The view (`mountMindMapView`, exported from `brainstorming/index.ts`)
is assembled from these parts: a map manager, a canvas with a derived layout
(`mind-map-layout.ts`), an ARIA tree outline, a selected-node panel and map
trash. Keyboard moves come from `mind-map-moves.ts`. The view gets a read
port and a command callback from `writing-view`, and never imports the book
feature or storage. See
[ADR 0023](docs/adr/0023-named-mind-maps-in-book-snapshot.md).

## Copying mind-map nodes (ticket 25)

The book application accepts `copy-node-to-board` alongside map commands and
adds one independent idea card in the existing fenced snapshot save queue.
It copies saved title, body and stable chapter links, including links to
recoverable chapters, with a new identity and normal board placement. No
schema, backup format or storage changes are needed. The selected-node button
requires saved changes and no pending node edit; while saving or after failure,
the author retries saving the existing card rather than creating another.

## Restore points and retention (ticket 26)

The recovery feature owns the pure retention policy (`restore-points.ts`),
the `CheckpointScheduler`, backup reminders (`backup-reminder.ts`, shown in
full under Book backup and briefly in the save bar by `backup-notice-view.ts`,
through a slot the writing page reserves), cleanup
rules (`storage-cleanup.ts`) and the "Restore points" and "Storage and
cleanup" views, behind the `RestorePointStore` and `StorageMaintenance`
ports. Browser adapters (`restore-point-store.ts`, `storage-maintenance.ts`,
`backup-request-log.ts`) implement them over the writing database and local
storage. The book feature owns chapter recovery (`chapter-recovery.ts`) and
trash eligibility and purging (`trash-retention.ts`, with
`brainstorming/trash-expiry.ts`). `validateWritingTransition` accepts a
commit time and re-derives any permanent removal. App composition
(`app/restore-workflows.ts`) pins the committed book before recovering a
chapter through the session queue. Checkpoints run after saves in their own
transaction, so they never fail a save. See
[ADR 0024](docs/adr/0024-restore-points-and-explicit-retention.md).

## Release verification (ticket 28)

`WritingSession.state` returns one deeply frozen snapshot, shared by every
reader until the session publishes again. Views read it freely; any mutation
throws. Writers go through session commands, and code that must alter book
data clones it first. This removed full-book copies from the typing path. See
[ADR 0026](docs/adr/0026-shared-frozen-session-snapshots.md).

The PDF viewer owns its PDF.js localization (`GenericL10n`) and destroys it on
close. PDF.js's default instance observed the long-lived reader container and
was never released, retaining each viewer's message bundle.

Release browser checks live in `tests/browser/release-*.spec.ts`. They cover
journeys for every template, cross-browser backup/transfer equality, layout
and accessibility audits, and large-fixture performance budgets. The
Chromium-only `chromium/viewer-memory.spec.ts` checks for steady heap use.
The audit helpers in `accessibility-audit.ts` measure WCAG 2.2 AA target sizes,
text contrast, focus indicators and horizontal overflow.
