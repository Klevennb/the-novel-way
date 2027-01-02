# The Novel Way data model and recovery

## Current storage contracts

Database 7 holds a library of independently editable entries. The supported
maximum versions are library entry 2, book 15, chapter document 3, word
count 1, backup 6 and transfer 5. See
[`STORAGE_VERSIONS`](../src/shared/primitives/storage-versions.ts).
Older supported records keep their original representation. Each chapter
uses document 1 for prose, 2 for footnotes without citations, or 3 for
citation references. These versions can coexist in chapters, chapter trash,
restore points and staged snapshots. The offline worker checks version
ranges before changing caches. An invalid or newer version blocks the
update and leaves the installed cache and records in place.

A separate database, `the-novel-way-sharing` version 1, holds beta reading
sharing credentials. It is described under
[Sharing access](#sharing-access-beta-reading-ticket-03). No backup, transfer,
restore point or diagnostic reads it.

## Format history

Bookshelf ticket 11 adds permanent removal without a version change. After at
least 30 days of elapsed time since `trashedAt`, a confirmed removal deletes,
in one transaction: the entry's `library` row, its `heads` and `control` rows
at `storageKey`, every `books`, `recovery` and `stages` row whose association
owner is the entry plus those `associations`, and its `reading` and `print`
rows keyed `[entryId, *]`. Only the slot entry (`storageKey: "active"`) also
loses rows keyed by its bare portable book ID. Local-storage backup reminders
for the entry are removed after commit. `assets` are never deleted by removal;
the existing cleanup scan decides reclamation. Legacy-associated records are
kept. An unreadable association, or another head pointing to an owned dataset,
refuses the removal. See [ADR 0036](adr/0036-permanent-book-removal.md).

Bookshelf ticket 10 raises the library entry contract to version 2 with a
required `trashedAt` (ISO UTC or `null`). Version 1 rows remain valid and
mean "not trashed"; they are not rewritten to upgrade them. Moving to Trash
and restoring write only the entry payload and advance the entry's control
generation with no owner. Datasets, history, stages, reading and print rows,
`summary`, `lastOpenedAt`, `lastEditedChapterId` and assets are unchanged.
`STORAGE_VERSIONS.library` is 2, so earlier builds and offline workers fail
closed. The database version is unchanged. See
[ADR 0035](adr/0035-book-trash.md).

Document version 2 adds inline footnote markers `{ kind: "footnote", id,
body }` among a text block's runs. `body` is trimmed, nonblank plain text of
at most 10,000 code units; marker IDs are unique within the chapter. A
chapter uses version 2 exactly when it has a marker, so existing chapters
stay version 1 and the book schema is unchanged. Markers count as one
position in passage offsets and add no words. JSON transfers declare the
newest `documentVersion` among all chapters, trash and retained
copies. See [ADR 0038](adr/0038-inline-footnotes.md).

Document version 3 adds citation references `{ kind: "citation", id,
citationId }` among a text block's runs. A reference keeps only the cited
citation's ID; its details stay in the book's `citations`. Reference and
footnote IDs are unique together within the chapter, and both share one
numbering. A chapter uses version 3 exactly when it has a reference,
otherwise version 2 when it has a footnote, otherwise version 1. A
reference to a citation that is not in the book stays valid and is
preserved. Deleting a cited citation is refused, and chapter recovery
brings missing cited citations back from the restore point. Transfers
declare a `documentVersion` of 1, 2 or 3. `STORAGE_VERSIONS.document` is 3.
See [ADR 0039](adr/0039-citation-references.md).

The reader projection carries each marker as `{ id, number, label, kind }`
with either the footnote `body` or a `citation` copy of the cited source's
reader-facing fields (null when the source is missing). Uncited sources and
private notes are never projected. Reading offsets and stored reading
positions count only text runs, so markers never shift them and no reading
state migration is needed. See [ADR 0041](adr/0041-reader-markers.md).

The print input gives each chapter `notes: [{ id, label, kind:
"footnote" | "citation", paragraphs }]`, one per marker in reading order.
Text runs may be `{ marker: id }`. Notes are derived on each generation and
never persisted; because they enter the print key, changing a footnote, a
cited source, a marker or the marker style makes earlier PDFs stale. The
print renderer version in every print key is now 4, which marks all earlier
PDFs stale. The database, book schema, backups and transfers are unchanged.
See [ADR 0042](adr/0042-pdf-footnotes.md).

Book schema 15 adds `markerStyle: "symbols"`, with an optional cover and
optional non-empty `citations`. Books using numbered markers, the default,
keep schema 12, 13 or 14, and switching back to numbers returns to the older
schema. Labels are derived from marker positions and never stored.
`STORAGE_VERSIONS.book` is 15. Backup and transfer formats are unchanged;
their manifests accept schema 15, and transfers declare the active book's
schema. See [ADR 0040](adr/0040-marker-styles.md).

Book schema 14 adds a non-empty `citations` array of `{ id, kind, title,
creators, publication, published, url, details }` with an optional cover.
`kind` is `website`, `book`, `article` or `other`; text is trimmed and
bounded; `url` is empty or an `http`/`https` address. IDs are unique.
Books without citations keep schema 12 or 13, so no stored book is
rewritten and removing the last citation returns to the older schema.
`STORAGE_VERSIONS.book` was 14. Backup and transfer formats are unchanged;
their manifests accept schema 14. See [ADR 0037](adr/0037-book-citations.md).

Book schema 13 adds a required `cover` setting with either `{assetId}` or
`{omitted}` containing the original file metadata. Books without covers
continue to use schema 12. The derived summary may include `coverAssetId`.
Backup 6 and JSON transfer 5 apply when any current or retained book has a
cover. The active schema in the header can therefore still be 12. Removing
a cover leaves its file eligible for ordinary grace-period cleanup only when
all stored datasets, stages and retained copies have released it.
See [ADR 0034](adr/0034-book-covers.md).

Bookshelf imports use the existing restored origin and a fresh UUID for the
entry, dataset, control and head, including on an empty shelf. Local revision
starts at zero. Each recovery row has a fresh storage key and retains its
portable record ID. Reading and print keys pair the new entry with the
portable book. No database or archive version changes.

JSON imports retain activity and textual recovery records as supplied. The
transfer decoder rejects asset references throughout the snapshot, including
trash and history. Omitted pictures keep their block IDs and never look up
local files by name or hash.

Bookshelf ticket 05 adds optional lastEditedChapterId to the library row.
Only a string identifying a current chapter is used, and a missing or invalid
value falls back to the first available chapter. This local field is separate
from reading position and portable book data. Setup uses the existing
the-novel-way-onboarding-v1 session key. Database and book versions are unchanged.

Bookshelf ticket 04 adds an optional ISO UTC `lastOpenedAt` to library
rows, separate from `summary.editedAt`. Rebuilding a missing summary
leaves unknown edit times null. The shelf never uses recency to select a
destination for writes. See [ADR 0030](adr/0030-bookshelf.md).

Bookshelf ticket 03 stores reading positions, reader preferences and print
layouts in the existing `reading` and `print` stores as
`{ id: [entryId, bookId], payload }`. The original entry can still read its
older string-keyed rows when a tuple is absent. New writes and restores use
the tuple, leaving old values intact. Backups and transfers contain the
selected payloads without local entry IDs. Database 7 and portable formats
are unchanged. See [ADR 0029](adr/0029-entry-bound-book-views.md).

Bookshelf ticket 02 keeps database 7 and portable format versions unchanged.
Authoring/recovery adapters bind to local entries. New stages are associated
with their destination, and checkpoint limits/retention use only that entry's
associations. Portable recovery IDs can be stored under distinct row keys
across copies. Legacy recovery stays separate from per-entry backups/history.

A library row can contain a rebuildable `summary` beside its unchanged
version-1 `payload`: `{ revision, bookId, title, author, words, target,
editedAt }`. Saves/activation commit these values atomically; missing legacy
summaries and unknown edit times are not guessed. Backup reminders use
per-entry local-storage keys with legacy fallback only for the original slot.
See
[ADR 0028](adr/0028-entry-bound-authoring-and-recovery.md).

Bookshelf ticket 01 raises the database to version 7 and adds library entry
version 1. Book 12, document 1, word count 1, backup 5 and transfer 4 are
unchanged. Two additive stores separate a stable local **library entry**
identity from the portable book identity:

- `library`: an entry ID mapped to `{ version: 1, id, storageKey, bookId |
  null, registeredAt, origin }`.
- `associations`: `books:`, `recovery:` or `stages:` plus the record ID,
  mapped to `{ version: 1, store, recordId, owner }`. The owner is
  `{ kind: "entry", entryId }` or
  `{ kind: "legacy", reason: "other-book" | "unreadable" | "no-current-book" }`.

The migration registers the book in the `"active"` head once. That entry keeps
`storageKey: "active"`, so existing head/control lookups and the library
resolve the same rows. Every retained dataset, restore point and stage is then
associated by its portable book ID, without rewriting a payload. Interrupted
or failed upgrades leave database 6 unchanged and retry whole. Creation,
activation and restore-point commands keep associations current in their own
transactions. The catalog, writing and recovery views, reader, print
settings and backup reminders all use local entry identity. See
[ADR 0027](adr/0027-local-library-entries.md).

Ticket 27 leaves database 6, book 12, document 1, word-count 1, backup 5 and
transfer 4 unchanged. The independent supported versions are catalogued in
`storage-versions.ts`. Older books open read-only until an explicit upgrade
pins their exact raw snapshot with reason `pre-migration`, stages a validated
canonical snapshot and atomically changes the head. Neither launch nor failure
repeats conversion automatically. No attempt flags or new stores are required.
Unknown versions remain untouched. Native diagnostic downloads include all
stores and binary data, separately from importable backups. See
[ADR 0025](adr/0025-storage-upgrades-and-compatible-cache-updates.md).

The initial fixture contracts and storage experiment are documented in
[experiment evidence](experiments/phase-0.md) and [the plan](implementation-plan.md).

## Identity and versions

Book schema 10 combines ticket 21 with the idea board and adds optional
`goalBaseline: { date: ISO calendar date, words: nonnegative safe integer }`.
This records manuscript words at an explicit goal edit, fixing that reporting
day's suggestion even as activity changes. Later days derive opening counts
from manuscript words minus daily net activity. A baseline requires a goal;
removing a goal removes its baseline. Both schema-9 shapes and schema 1–8 snapshots normalize in memory
without changing original records. Full backups support schema 10 and JSON
transfers export 10 while still importing 8 and both schema-9 shapes. Database version 6, count version 1,
and package format versions are unchanged. See [ADR 0022](adr/0022-adaptive-writing-goals.md).

Book schema 12 (ticket 26) adds the `chapter-recovered` activity kind and
permits chapters removed permanently from expired trash: a chapter absent
from the book is valid only when its activity ends with its removal. Schema
11 snapshots normalize to 12 in memory without rewriting storage. Recovery
records gain an optional `reason`; backup format 5 and transfer format 4
carry it. See "Restore points and retention" below and
[ADR 0024](adr/0024-restore-points-and-explicit-retention.md).

Book schema 11 adds named mind maps (`mindMaps`, below). Schema 1–10
snapshots normalize to 11 with no maps, without changing original records.
Full backups support schema 11; JSON transfers export 11 and still import
schemas 8–10. See [ADR 0023](adr/0023-named-mind-maps-in-book-snapshot.md).

Ticket 18 adds `frontMatter: { titlePage: boolean, contents: boolean }` to
the stored print layout, defaulting to neither. A layout without it (stored,
backed up or transferred before ticket 18) reads as no front matter, so the
database version, backup format 4 and transfer format 3 are unchanged; an
app from ticket 17 refuses a package whose layout has the field. The print
renderer version in every print key is now 2. See
[ADR 0017](adr/0017-optional-front-matter.md).

Ticket 17 adds database version 6, backup format 4 and JSON transfer format 3.
The additive `print` store holds `{ id: bookId, payload }` outside every book
snapshot, where `payload` is the print layout: `{ trim: "5x8" | "5.25x8" |
"5.5x8.5" | "6x9" | "a5" | "letter", font: "serif" | "sans", fontSize: 9–14,
lineHeight: 1–2, marginVertical: 0.5–1.5, marginHorizontal: 0.5–1.5, indent:
0–3, paragraphSpacing: 0–2, pictureWidths: { small, medium } }` (points,
inches and em; picture widths are integer percentages 20–100 with small ≤
medium, frontMatter }`). Defaults are
6x9/serif/11/1.35/0.75/0.75/1.5/0/{35, 65}/no front matter. Unreadable
stored layout opens as the default and is never treated as valid. Full
backups carry the active book's layout as a hashed `print.json`; a package
with one is format 4 (which may also hold `reading.json`), otherwise format 3
or 2 as before, and formats 1–3 may not contain it. Transfer format 3 adds
optional `print`; formats 1–2 still import without it. Activation writes the
incoming layout for the selected entry and incoming book ID and otherwise leaves the
destination's. PDF artifacts are derived data kept in memory only and are
never persisted or backed up. Book schema 8, document version 1 and
word-count version 1 are unchanged. See
[ADR 0016](adr/0016-print-layout-and-pdf-artifacts.md).

Ticket 16 adds database version 5, backup format 3 and JSON transfer format 2.
The additive `reading` store holds `{ id: bookId, payload: { preferences,
position } }` outside every book snapshot, so reading never changes a book
revision or needs editing control. `preferences` is `{ font: "serif" | "sans"
| "mono", size: 14–32, lineHeight: 1.2–2.4, measure: 20–48, paragraphSpacing:
0–2 }` (defaults serif/20/1.6/36/1); `position` is null or `{ chapterId,
chapterIndex, blockId | null, blockIndex, offset }`, where `offset` is a UTF-16
offset into the block's reading text and the ordinals only guide fallback to
the nearest surviving block or chapter. Unreadable stored state opens as
defaults and is never treated as valid. Full backups carry the active book's
reading state as a hashed `reading.json`; a package with one is format 3,
otherwise format 2 as before, and formats 1–2 may not contain it. Transfer
format 2 adds optional `reading`; format 1 still imports without it.
Activation writes incoming reading state for the selected entry and incoming book ID and
otherwise leaves the destination's. Book schema 8, document version 1 and
word-count version 1 are unchanged. See
[ADR 0015](adr/0015-scrolling-reader-and-reading-state.md).

Ticket 15 adds book schema 8 and JSON transfer format 1. A picture block has
exactly one source: `assetId` (a stored asset) or `omitted: { name, mediaType,
size, width, height, sha256 }` (a file a transfer left out, with no asset
reference). Only schema 8 books may contain omitted pictures; schema 1–7
books normalize to 8 in memory without rewriting storage. Omitted pictures
keep block identity, caption, alt/decorative and width, so picture notes and
caption counts are unchanged, and need no assets in full backups. The
transfer file is UTF-8 JSON `{ format: "the-novel-way-transfer",
formatVersion: 1, schemaVersion: 8, documentVersion: 1, countVersion: 1,
exportedAt, mediaPolicy: "omitted", active, recovery }`, bounded to 128 MiB
and nesting depth 32. Every picture in the active book, its trash and every
retained copy must be omitted. Import into an empty installation stages with
`expected: null` (refused if a book appears); import over a book requires a
verified full backup as in ticket 14. A retained copy that matches a local
copy apart from picture sources is not re-imported. `BackupRepository` adds
`history()`. Database version 4, document version 1, word-count version 1 and
backup format 2 are unchanged; backup manifests declare schema 8 and accept
1–8. See [ADR 0014](adr/0014-json-book-transfer.md).

The former ticket 14 replacement setup draft is no longer written. Existing
session values are left untouched. See [ADR 0031](adr/0031-additive-creation.md).

Ticket 13 adds book schema 7, database version 4 and backup format 2.
Production chapters may contain `picture` blocks `{ id, kind, assetId, caption,
alt, decorative, width: "small" | "medium" | "full" }` and `placeholder` blocks
`{ id, kind, description }`. A picture needs nonblank alt text or
`decorative: true`. Captions count as manuscript words; placeholders are
excluded from the manuscript projection and counts. Note anchors add
`{ kind: "picture", blockId }` (picture blocks only), and a detached anchor's
`previous` may be a range or a picture. Schema 1–6 books normalize in memory to
7 without rewriting storage. The additive `assets` store holds
`{ id, metadata, original, display }` where `metadata` is `{ id, name, addedAt,
mediaType, size, width, height, sha256, display: { mediaType, size, width,
height, sha256 } }`. Assets are immutable, written before any block refers to
them and never deleted automatically (explicit reclamation arrived in ticket 26). Every save verifies newly
referenced assets exist in the same transaction. Backup format 2 adds
`assets/<id>/original` and `assets/<id>/display` entries and a manifest
`assets` metadata list; it must carry exactly the assets referenced by the
active book and retained recovery copies, each re-hashed and re-inspected.
Format 1 packages still import. Recovery downloads reference pictures by
asset ID only and may carry `unprocessedPicture`. See
[ADR 0012](adr/0012-manuscript-pictures.md).

Ticket 12 adds book schema 6. Note `anchor` is `{ kind: "chapter" }`,
`{ kind: "range", from, to, excerpt, context: { before, after } }` with
`from`/`to` as `{ blockId, offset }` (UTF-16 offsets into text blocks), or
`{ kind: "detached", previous: <range>, reason: "content-removed" }`. Ranges in
live and trashed chapters must resolve to nonempty text; excerpts are bounded
to 240 code points and context to 60 per side. Excerpt and context are private
authoring data, excluded from reader/print projections and word counts but
included in backups and recovery files. Prose, mapped anchors and activity
commit in one snapshot. Strict schema 1–5 books normalize in memory to schema
6 without rewriting source payloads. Backup format 1 accepts manifests 1–6 and
exports 6. Database version 3, document version 1 and word-count version 1 are
unchanged. Rejected editor drafts add `unprocessedAnchors` to recovery
downloads. See [ADR 0011](adr/0011-passage-note-attachments.md).

Ticket 11 adds book schema 5 and `writingPreferences: { font, size, lineHeight,
margin, indentation, paragraphSpacing }`. Font is `serif`, `sans` or `mono`;
size is 12–36 px, line height 1–3, surface margin 0–64 px, first-line indent
0–4 em and paragraph spacing 0–3 em. Defaults are serif/18/1.7/16/0/1.
Strict schema 1–4 books normalize to schema 5 in memory, preserving all chapters,
trash, notes and activity; their original persisted payload is untouched until
an explicit save. No database upgrade or destructive migration is needed.
Backup format 1 accepts manifests 1–5 and exports schema 5. Active and retained
snapshots validate independently. Canonical document version 1 and word-count
version 1 are unchanged.

Production editing now admits paragraphs, headings, emphasis, quotations and
scene breaks through the canonical adapter; ticket 13 adds pictures and
placeholders.
Unknown elements, marks, fields and versions fail validation without replacing
the source. Every changed canonical document captures dated before/after counts
at edit time, including paste and undo/redo. Formatting-only edits have equal
counts. Writing preferences enqueue independent snapshots with no activity.
Reader/print projections whitelist manuscript fields and omit these settings.
Recovery may additionally carry `unprocessedDocument` and `unprocessedEditor`
with the rejected draft's book/chapter identity. A failed conversion cannot be
retargeted; editor retry validates and applies retained content before remounting.
See [ADR 0010](adr/0010-formatted-writing-and-preferences.md).

Ticket 10 adds book schema 4. `chapter` is nullable only when `remainingChapters` is empty. Chapters have optional `status` (defaults to Not started) and `wordTarget` (defaults to no target); supplied targets must be positive safe integers. `trash: [{ chapter, index, groupId, removedAt }]` preserves full removed chapters; private notes retain their original chapter IDs and stay in the book. Act groups may be empty. Live and trashed IDs are globally unique, and group membership references live chapters only. Activity supports `kind` (`writing`, `chapter-removed`, `chapter-restored`) and captured `chapterTitle`. Deletion takes the chapter count to zero; restoration takes it from zero back to its preserved count. Trash counts must match the latest removal. Schema 1–3 normalize in memory to schema 4 with empty trash; database version 3, document version 1, word-count version 1 and backup format 1 are unchanged. Manifests now declare schema 4 and accept schemas 1–3. Trash was retained indefinitely until ticket 26 added explicit permanent removal of entries older than 30 days. See [ADR 0009](adr/0009-chapter-organization-and-trash.md).


Ticket 09 adds book schema 3: `author` (empty when omitted), ordered `remainingChapters` after the existing first `chapter`, `groups: [{ id, title, chapterIds }]` and nullable `goal: { target, start, end }`. Chapter IDs are unique, group membership is one-level/non-overlapping, notes refer to any available chapter, and activity/count continuity is validated independently per chapter. Schema-1/2 books normalize in memory without rewriting storage. Full backups declare schema 3 and preserve all new fields; database version 3 remains unchanged. Creation atomically commits all chapters, guidance, groups, goal and ownership. Onboarding uses temporary same-tab session storage, outside the committed book. See [ADR 0008](adr/0008-starting-template-onboarding.md).

Ticket 08 adds book schema version 2 with `notes: [{ id, chapterId, title, body, anchor: { kind: "chapter" } }]`. Titles may be empty; text is plain. IDs must be unique and owners must identify the supported chapter. Strict version-one books normalize to version two with empty notes in memory, without rewriting storage on load. Explicit saves commit the updated schema atomically; database version 3 and manuscript/count versions stay unchanged. Malformed notes/future anchors are preserved in recovery. Note-only changes preserve manuscript and activity exactly. New full backups retain ZIP format 1 and declare schema 2; schema-1 backups still import, with active and retained snapshots normalized independently. Session removal undo is transient and available in draft recovery, not persistent trash. See [ADR 0007](adr/0007-private-chapter-notes.md).

Ticket 06 implements database version 3 and full-backup format version 1 for the production writing subset. `heads` contains `{ id: "active", datasetId }`; `books` retains saved envelopes by dataset ID, including the original `active` row. The additive upgrade creates the pointer without rewriting book bytes. `recovery` contains `{ id, payload: { id, createdAt, saved } }` pinned immutable snapshots. `stages` contains `{ id, payload: { snapshot: { active, recovery }, baseline, control, createdAt } }` until successful activation. There is no automatic pruning. Full backups include pinned and staged recovery content but exclude staging baselines and session control. Destination revision/ownership advance at atomic pointer handoff. See [ADR 0005](adr/0005-portable-backups-and-staged-restore.md).

Ticket 05 extends the implemented database to version 2 with an additive `control` store. The existing `books` record and book/document/count versions remain unchanged. `control` holds `{ id: "active", payload: { owner: string | null, generation: nonnegative safe integer } }`. Creation writes both stores atomically. Takeover compares the expected owner, generation, and book revision; saves verify the captured owner/generation before idempotency and expected-revision checks. This browser coordination metadata is excluded from recovery files and future backup/transfer snapshots. A recorded owner whose page no longer holds its Web Lock counts as released; the record's shape is unchanged ([ADR 0053](adr/0053-editing-control-follows-the-page.md)). A version 1 preservation fixture upgrades the database and verifies identical book data before competing claims. No destructive content migration or rewrite occurs.

Conflict recovery files contain the latest local book, the last known committed baseline revision, an optional committed conflict snapshot, and any drafts retained after explicit recovery. Presentation conversion failures can additionally include `unprocessedText`. These fields preserve recovery material without merging it into the active book or crediting it as committed activity. Recovery import remains future work.

Implemented first-chapter subset (ticket 04): database `the-novel-way-writing`, database version 1, `books` store, one `{ id: "active", payload: { revision, book } }` record. `book` has `schemaVersion`, `countVersion`, `id`, `title`, `createdAt`, `reportingTimeZone`, one `{ id, title, document }` chapter, and activity entries `{ id, chapterId, occurredAt, date, before, after, countVersion }`. Database, book, document, and count versions are separate even though each currently equals 1. The timezone is fixed at creation; dates are captured at edit time, never recalculated at save time. Validation checks activity identity, chapter references, date attribution, count continuity and the final manuscript count.

Each expected-revision transaction writes the entire validated envelope atomically. Identical retries return the committed revision; stale differing content fails. Unsupported records remain unchanged and downloadable. The dedicated production database has no prior supported production schema to migrate; fixture databases remain unchanged. Before introducing a new version, follow the preservation and staging migration strategy below. Recovery JSON currently preserves the live buffer and its committed baseline revision; it is not yet an importable book backup or JSON transfer. See [ADR 0003](adr/0003-first-chapter-persistence.md).

Use opaque stable identifiers for books, chapters, groups, blocks, notes, assets, cards, maps, nodes, connections, restore points, and activity operations. Display order is never encoded in an ID.

Keep database schema version, document schema version, backup format version, JSON transfer format version, and word-count algorithm version distinct. Maintain a monotonic book revision for atomic updates and a manuscript/print-input revision for derived artifacts. Any field influencing printed content must invalidate the print-input key.

A dataset holds one coherent book state. Each library entry has its own
head pointing to its current dataset. Restoration switches only that
entry's head after validation in the committing transaction. Retained
datasets and interrupted stages remain separate from the shelf.

## Proposed records

| Record | Main fields and invariants |
| --- | --- |
| ActiveBook | Active dataset ID and revision; at most one pointer. Superseded by per-entry heads (ADR 0027); `"active"` remains the first entry's storage key. |
| LibraryEntry | Stable local entry ID, head/control storage key, portable book ID (nullable when unreadable), registration time and origin. Distinct entries may hold the same portable book. |
| RecordAssociation | Entry or explicit legacy ownership of a stored dataset, restore point or stage; never stored inside the record. |
| Book | Stable book ID, title, optional author name, created/updated timestamps, reporting timezone, template provenance, ordered chapter/group IDs, revision. |
| Chapter | ID, title, optional author-only summary, optional group ID, status, optional positive word target, document version, content, revision. Order belongs to the book structure. |
| ChapterGroup | ID, title, ordered chapter IDs; one-level act organization with no cyclic/nested grouping. A chapter occurs in exactly one location in book order. |
| Note | ID, owning chapter ID, title/body, anchor union, created/updated timestamps. A note never becomes reader-facing manuscript text. |
| Asset | ID, source hash, original bytes, MIME type, size, image dimensions, validated derivative metadata. Caption and accessibility text belong to the picture occurrence, not a globally shared asset. |
| IdeaCard | ID, kind, title/body, chapter IDs, canvas position. Kind initially character/place/scene/idea. |
| IdeaConnection | ID, source/target card IDs, optional label; endpoints must exist or be retained together in trash. |
| MindMap | ID, title, root node ID, saved viewport. Multiple maps may belong to the book. |
| MindMapNode | ID, map ID, parent ID or root designation, sibling order, title/body, optional chapter links, collapsed state and layout position. Parent must be in the same map; cycles forbidden. |
| WritingGoal | Target words, inclusive start/end dates, revision; absence represents no goal. Dates are valid calendar dates with start no later than end. |
| ActivityOperation | Unique operation ID, chapter ID, UTC occurrence instant, reporting date, change kind, before/after counts and count-algorithm version. Retry of the same operation is idempotent. |
| Preferences | Independent writing, scrolling-reading, and print settings; print settings include trim size, margins, font, size, leading, indentation, spacing, and front-matter flags. |
| ReadingPosition | Chapter/block identity and semantic offset, with ordinal hints (implemented for scrolling reading in ticket 16, outside the book snapshot); fixed pages add an optional artifact key/page index hint. Missing content falls back to the nearest surviving block, then chapter. |
| RestorePoint | ID, reason, timestamp, book revision, immutable snapshot manifest and asset references, retention/pinned state. |
| TrashEntry | Original entity/subtree, original ordering/links, deletion date, restoration context, referenced assets. |
| PrintArtifact | Derivation key, PDF bytes or cache reference, total pages, front-matter pages, chapter ranges and destinations. Disposable derived state, never manuscript truth. |

Atomic changes may touch several records. Choose IndexedDB object stores and indexes for actual access patterns during phase 1; avoid serializing every binary asset into every chapter record.

## Canonical chapter document

Represent a document as ordered semantic blocks with IDs. Proposed block types are paragraph, heading, quotation, scene break, picture, and picture placeholder. Paragraph-like blocks contain ordered text runs with explicit emphasis marks. A picture contains caption, alt/decorative choice, and semantic width choice, with a discriminated source: available (a valid asset ID) or omitted by JSON transfer (source metadata, without a live asset reference). This explicit omitted state differs from an empty picture placeholder and from an unexpectedly missing/corrupt asset.

Support a bounded, explicit nesting model. A chapter title is metadata; internal headings are content. Treat empty text, Unicode, line breaks, and scene separators consistently across editor, reader, count calculation, and PDF conversion.

Do not persist rendered HTML, DOM coordinates, editor library objects, or PDF layout boxes as canonical content. Preserve source image bytes even when display/export derivatives are generated. Never replace missing source content with an empty paragraph to make validation pass.

Unknown document types or future versions retain their raw payload. Show a safe diagnostic/read-only representation, allow a full backup, and block destructive editing/export that would omit unknown material. Known migrations may transform them only with preservation fixtures and a prior safety copy.

## Note anchors and edits

Tickets 12 and 13 implement chapter, text-range, picture and detached anchors
as described below.

Use a discriminated anchor union: chapter, text range, picture block, or detached. Text ranges refer to stable start/end block IDs and offsets, with an excerpt/context retained for recovery. This excerpt remains private and never enters reader projections.

The editor adapter maps ranges through each transaction, including insertion, deletion, splitting, merging, and undo/redo, then returns canonical anchor changes with the content change. Do not rely on raw character offsets staying valid after edits. Partial deletion shortens a valid anchor; total deletion yields detached state while preserving note content and prior context.

Picture removal detaches its targeted notes. Chapter deletion retains the whole chapter, notes, and media references in trash. Restoring a chapter restores those relationships. Reattachment is explicit when the prior location cannot be recovered reliably; fuzzy text matching must not silently attach to the wrong passage.

## Commit protocol

1. Validate the command, expected active dataset/revision, document and anchor changes, and asset references. Prepare hashes/derivatives outside the database transaction.
2. In one read/write transaction, verify editing ownership and expected revision; persist document/structure/notes plus activity and asset references; increment the book revision.
3. Resolve success only after commit. If the expected revision changed, return a conflict without overwriting. If storage fails, abort all changes and retain the UI buffer.
4. Notify other views and enqueue derived calculations only after commit. Reader/count queries use an internally consistent revision.

An operation may carry multiple per-date deltas if a queued buffer spans midnight. Coalescing saves must not coalesce distinct reporting days or lose edit identifiers. Store aggregates only as rebuildable projections of the activity records; this limited progress ledger is not a general event-sourced model.

Structural adjustments contribute to daily net manuscript growth with their operation kind clearly labeled, so restored content is not presented as newly drafted text. A chapter move within the book has zero book-level growth. Historical chapter deltas remain interpretable after chapter deletion through stable identity and retained metadata.

## Backup package

Implemented backup subset (tickets 06/08/09/10/13): `.novelway` is an ordinary ZIP containing `manifest.json`, `book.json` (the saved production writing envelope), `recovery/<uuid>.json` records and, in format 2, `assets/<id>/original` and `assets/<id>/display` picture files. The manifest specifies `format: "the-novel-way-backup"`, `formatVersion: 2` (format 1 is still accepted), `schemaVersion: 7` (legacy schemas 1–6 are accepted), `bookId`, `files: [{ path, size, sha256 }]` and `assets` (picture metadata). Its exact entry list, CRCs, SHA-256 hashes, unique IDs and references must validate before staging, and the carried pictures must equal those referenced by the active book and recovery records. Bounds are 256 MiB compressed, 384 MiB expanded and 4,096 entries (up to 254 recovery records and 1,920 pictures). Chapter, passage and picture notes (attached or detached), pictures, placeholders and all supported canonical formatting are preserved, including retained recovery snapshots and trash. Chapter groups, statuses, targets and trash are included. Graphs are added by later feature slices, together with extended codecs and round-trip tests; the following larger layout remains planned.

Propose a versioned ZIP package with a custom `.novelway` extension:

```text
manifest.json          # Format/schema versions, book ID, file hashes, sizes
book.json              # Current content, notes, board/maps, goals, settings
activity.json          # Writing and structural adjustment history
recovery/              # Retained restore manifests and trash
assets/                # Original/required derivative bytes by stable asset ID
```

The backup includes all data required to resume authoring and restore retained history. Do not include rebuildable PDF caches, object URLs, browser tab ownership, or executable code. Validate the manifest, unique IDs, references, dimensions, schema versions, hashes, and expanded size before activation. Bound archive entry count/size, reject duplicate or unsafe paths, and reject corrupt/missing required assets without changing the current book.

Do not silently truncate an oversized package. Explain the capacity failure and leave the original book and incoming file untouched. A future schema is preserved as an import candidate but cannot be partially activated by an older app.

## JSON transfer file

Implemented in ticket 15 as described in the identity section above. The
omitted source uses the presence of `omitted` instead of `assetId` rather than
a nested `source` union.

Provide an additional standalone UTF-8 `.json` file for moving a book between computers without pictures. It is an authoring transfer format, distinct from reader-facing PDF export and the full `.novelway` backup.

Use an envelope with `format: "the-novel-way-transfer"`, `formatVersion`, document/count versions, export time, `mediaPolicy: "omitted"`, and the validated book snapshot. Include current manuscript structure and formatting, notes/anchors, board/maps, goals/activity, preferences, trash, and retained textual restore points. Preserve stable IDs; keep all asset metadata needed to identify omitted pictures, but no binary/base64 image data, thumbnails, blob URLs, PDF bytes, or tab/session ownership.

Build the transfer from an immutable snapshot. Convert picture sources to explicitly omitted sources throughout live content, trash, and recovery snapshots, retaining block IDs, captions, alt text, width, and source name/dimensions/hash when available. Do not mutate the source book or delete its assets. Never resolve omitted source metadata against coincidentally matching assets in the destination book.

On import, offer reattachment at each omitted picture in the editor; its note anchors remain valid because the picture block survives. Reader/PDF projections omit absent image bytes and keep caption text, while empty unfilled placeholders remain editor-only. Preserve caption word counts; invalidate all print artifacts and recalculate pagination for the transferred content. Reattachment restores an available source without changing block identity.

Parse and validate the entire file before activation, with bounded file/nesting sizes, recognized versions, unique IDs, valid document/graph references, and explicit omitted-media declarations. Do not fetch external resources named in the file. Reject malformed, truncated, unsupported-version, or inconsistent input with an actionable message; do not silently accept partial content. Present the book title, chapter count, and omitted-picture count before import.

Reuse the staged import and active-pointer handoff below. A fresh installation can import without first creating a template book. Existing content requires the same preservation and explicit replacement flow as full backup import. Retain activity history instead of crediting the imported manuscript as new writing. JSON does not satisfy the full-picture backup requirement before replacement.

Test round trips between isolated Chrome and Firefox profiles in both directions, plus notes on omitted pictures, Unicode/formatting, trash/history, unknown versions, quota errors, interrupted imports, and unchanged source pictures. Re-export after import must preserve all non-image authoring content without creating dangling asset references.

## Restore and replacement

1. Capture the current revision and create/pin its safety restore point; if space is insufficient, stop and offer an external backup route without discarding state.
2. Read and validate the incoming package into a staged dataset. Keep the active book unchanged and ensure staged assets cannot be garbage-collected.
3. Validate every reference and document, then verify the active revision has not changed while staging. If it has, restart the safety snapshot/handoff rather than dropping intervening edits.
4. Switch the active pointer in one transaction. Retain the prior dataset for recovery; mark staging complete. Recover or remove incomplete staging safely on restart.

Starting a different book follows the same handoff, with an additional required externally downloaded backup that the author selects back for validation. Only then stage the chosen onboarding template (implemented in ticket 14: the package must hold the exact saved revision and picture hashes, and staging rechecks that revision atomically). Canceling or failing onboarding preserves the current book. A restore is a replacement, not an implicit merge.

Restoring an individual earlier chapter also snapshots current state and updates notes/assets consistently. Record its net count change as a recovery adjustment on the current day rather than rewriting earlier drafting activity. Whole-book restoration reinstates the package's activity history.

## Retention and asset lifecycle

Implemented in ticket 26; see "Restore points and retention" below. Pinned
safety points are kept apart from the rolling automatic history. Picture
files are protected while any dataset, recovery record, trash entry or stage
references them, and only verified unreachable files are deleted, on request.

Deleting an entity is reversible for at least 30 days, and afterwards until
the author removes it permanently. Expiring an automatic restore point
removes historical text only under the visible retention policy. Storage
pressure produces cleanup choices rather than silently deleting manuscript
content.

## Migration strategy

Database upgrades and document migrations are separate versioned transformations. Additive store changes may use the database upgrade mechanism; perform substantial content conversion using copy-and-validate staging. Dexie supports versioned upgrade transactions. [Dexie migration API](https://dexie.org/docs/Version/Version.upgrade())

Before any destructive migration, create a verified safety copy while the previous schema is still readable. Never delete source fields/stores in an initial upgrade before the safety copy exists. Keep old data until the migrated dataset and all media references pass validation and activation completes.

Include fixtures for every supported prior version, interrupted conversion, future/unknown types, missing images, orphan notes, and rollback. On failure, reopen the preserved version read-only with backup/recovery actions; do not retry a destructive transformation blindly at every launch.

## Required integrity assertions

- Each available library entry has one head pointing to its own dataset. Chapter IDs are stable and order and group membership must be valid within the book.
- Every available picture resolves to retained bytes; a picture omitted by JSON transfer has explicit metadata/state without a live asset reference. Every active note has a valid owner and valid or explicitly detached anchor.
- Map parents form valid trees; board connections reference existing cards; copied cards have independent identities.
- A save's content, anchor changes, activity, and revision either all commit or none do.
- Failed imports/restores/migrations never alter the active book; uncommitted UI work remains available on recoverable failures.
- A backup round trip preserves text, formatting, media hashes, notes, graphs, settings, goals, activity, and retained recovery data.
- JSON round trips preserve non-image authoring content and picture metadata without changing the source book's pictures; import regenerates derived page counts.
- Page artifacts are keyed to all relevant inputs; chapter counts plus front matter equal total pages; reader-facing PDF exports contain no author-only data. Backups and JSON transfers deliberately include private authoring material.


### Fixed-page reading hints (ticket 19)

The validated reading payload additionally accepts optional
`fixed: { artifactKey: string, pageIndex: nonnegative safe integer }`.
`pageIndex` is zero-based, includes front matter, and is used only with the
matching artifact key. A new artifact resolves the semantic chapter/block
position instead. Full backups, JSON transfers and retained recovery copies
preserve the hint with reading state; PDF bytes stay ephemeral. Existing
reading rows need no rewrite or database migration. See
[ADR 0018](adr/0018-fixed-page-reader.md).

### Derived writing progress (ticket 20)

Progress stores no additional fields. Current words are counted from live
chapter documents with count algorithm 1. Daily growth sums existing activity
`after - before` by its captured `date`; writing and chapter-removed/restored
adjustments are separate subtotals. Daily/per-chapter totals share the same
operations. Historical labels use captured chapter titles and stable IDs,
including chapters retained in trash. Restored books and JSON transfers keep
their recorded history, so opening progress never counts imports as new work.
See [ADR 0019](adr/0019-derived-writing-progress.md).

### Idea board (ticket 23)

Book schema 9 adds `ideaBoard: { cards, connections, cardTrash,
connectionTrash }` to the book snapshot. A card is `{ id, kind, title, body,
position: { x, y }, chapterIds }`: kind is `character`, `place`, `scene` or
`idea`; the title is non-blank; positions are whole numbers within 0–4000 ×
0–3000; chapter IDs are unique and name a live or trashed chapter. A
connection is `{ id, sourceId, targetId, label }` between two different
cards. The arrays' order is the list order. `cardTrash` entries are `{ card,
index, removedAt }`; `connectionTrash` entries add `reason: "explicit" |
"endpoint-removed"`. Identities are unique across live and trash. Active
connections need two live cards; retained ones need known cards; a suspended
(`endpoint-removed`) connection must still have a removed card.

Schema 1–8 books normalize to 9 with an empty board in memory; stored bytes
are untouched until the next save. Omitted pictures are allowed in schemas 8
and 9 only. Backup manifests accept schemas 1–9 and declare 9. JSON
transfers accept schemas 8 and 9, export 9, and require the header schema to
equal the raw book schema before normalization. No database, document,
word-count, backup-format or transfer-format version changed. Board text is
outside manuscript projections and counts. See
[ADR 0021](adr/0021-idea-board-in-book-snapshot.md).

### Named mind maps (ticket 24)

Book schema 11 adds `mindMaps: { maps, mapTrash }`. A map is `{ id, name,
nodes, viewport, nodeTrash }`: the name is non-blank, and `viewport` is
`{ x, y, zoom }`, with whole-unit pan within ±20000 and a whole-percent zoom
from 25 to 300. A node is `{ id, parentId, title, body, collapsed,
chapterIds }`. Exactly one live node per map has `parentId: null` (the
central topic). Every other live node's parent is a live node of the same
map, and every node is reachable from the central topic, so cycles are
impossible. Sibling order is the order of `nodes` filtered by parent. Node
positions are never stored; the layout is derived from the tree and
`collapsed`.

A `nodeTrash` entry is `{ nodes, index, removedAt }`. `nodes` holds a removed
branch: its root first, keeping its original `parentId` (a node the map still
knows), followed by its descendants, which form a tree under it. `index` is
the root's original sibling index. A `mapTrash` entry is `{ map, index,
removedAt }`. Map identities are unique across live and trash. Node
identities are unique across every map, live or removed, and never equal an
idea-card identity. Chapter links are unique per node and name a live or
trashed chapter.

Schema 1–10 books normalize to 11 with `{ maps: [], mapTrash: [] }` in memory.
Omitted pictures stay allowed in schemas 8 and later. Backup manifests accept
schemas 1–11. JSON transfers accept schemas 8–11, export 11, and still require
the header schema to equal the raw book schema. The save-time transition check
keeps committed maps, nodes and trash entries recoverable. No database,
document, word-count, backup-format or transfer-format version changed. Map
text is outside manuscript projections and counts. See
[ADR 0023](adr/0023-named-mind-maps-in-book-snapshot.md).

### Print page counts (ticket 22)

Page counts store nothing. They are read from the in-memory print artifact
for the current book and print layout, recalculated after each reload, and
never enter backups or transfers. See
[ADR 0022](adr/0020-progress-print-page-counts.md).

Ticket 25 copies saved mind-map nodes to independent idea cards. It adds no
persisted fields or relationships: cards retain their own identity, text,
position and chapter links. Existing snapshot validation, backups, transfers
and recovery copies preserve both items without synchronization.

### Restore points and retention (ticket 26)

Recovery records are `{ id, createdAt, saved, reason? }`, where `reason` is
`automatic`, `pre-restore`, `pre-replacement`, `pre-chapter-recovery` or
`pre-migration`. A missing reason marks a safety copy made before ticket 26.
Every non-automatic record is pinned until the author removes it.
Automatic points are added after committed saves, at most every five
minutes, and only when the book changed since its newest automatic point.
For each library entry, the newest 20 automatic points are kept, plus the newest
point of each of the last 30 reporting days in the book's timezone. Others
are deleted in the checkpoint transaction. Checkpoints never exceed the
254-record backup limit; they skip and report instead. Rows need no
database upgrade.

Activity may add `{ kind: "chapter-recovered", before, after }` for one live
chapter. Its counts are the chapter's current words (0 when absent) and its
restored words, dated on the recovery day. Recovered notes take the restore
point's version; notes added since are reconciled against the restored text.

Trash entries (chapters, cards, connections, maps and branches of live maps)
become eligible for permanent removal 30 days after `removedAt`. Removal is
explicit and must equal `purgeTrash(current, keys)` for eligible keys at
commit time. It drops removed chapters' notes and idea-card and mind-map links
to them, and keeps their activity.

The last full-backup download request is stored per browser in local
storage key `the-novel-way-backup-request-v1` as `{ bookId, revision,
requestedAt }`. It is outside every book snapshot, backup and transfer.

Backup format 5 is used exactly when a recovery record has a reason, and it
may include `reading.json` and `print.json`. Formats 1–4 must not carry
reasons. Transfer format 4 likewise, with formats 1–3 still importable.
Manifests accept book schemas 1–12; transfers accept schemas 8–12 and export
12. See [ADR 0024](adr/0024-restore-points-and-explicit-retention.md).

### Sharing access (beta reading ticket 03)

Only builds given a sharing service address create the
`the-novel-way-sharing` database. It has two stores, and each row's
`payload` is validated on every read; an unreadable row is reported and kept,
never replaced:

| Store          | Key                          | Payload                                                                                     |
| -------------- | ---------------------------- | ------------------------------------------------------------------------------------------- |
| `installation` | `"this"`                     | `{ credential, state: "pending" \| "active", activatedAt? }`                                |
| `bindings`     | `[entryId, portableBookId]`  | `{ entryId, portableBookId, bookId, grant, source: "enabled" \| "recovered", state, keySaved }` |

`credential` and `grant` are 32 random bytes in base64url. `bookId` is the
book's identity on the service, not its portable identity. `pending` marks a
request that was sent but whose answer has not been seen. The page asks the
service whether it took effect, then marks it `active` or removes it. The
recovery key is never stored.

A book recovery key file (`.novelway-key`) is JSON with `format`
`"the-novel-way-book-recovery-key"`, `formatVersion` 1, `service`, `bookId`,
`portableBookId`, `bookTitle`, `createdAt` and `key`. Unknown fields, a
newer version or a malformed value are refused. See
[ADR 0045](adr/0045-author-access-and-recovery.md).

The service's D1 schema is `service/migrations/0001_access.sql`. It has
`activation_codes`, `installations`, `books`, `book_grants` and `rounds`.
Every secret in it is a hex SHA-256 hash.

### Published rounds (beta reading ticket 04)

`service/migrations/0002_rounds.sql` extends `rounds` and adds three tables:

| Table           | Holds                                                                                                                 |
| --------------- | --------------------------------------------------------------------------------------------------------------------- |
| `rounds`        | Adds `name_key` (trimmed, lowercased name, unique among published rounds of a book), `state` and `closed_at`           |
| `versions`      | `(round_id, number)`, the confirmed `manifest` JSON and its SHA-256, chapter/word/picture counts, `published_at`       |
| `version_parts` | Each part a version names: `sha256`, `kind` (`chapter` or `picture`), media type and size                             |
| `round_parts`   | Each part a round has received; a chapter's JSON is in `body`, a picture's bytes are in KV at `rounds/<round>/<sha256>` |

A round's `state` is `uploading` (invisible to readers until every part has
arrived), `discarding` (being removed), `open` or `closed`. Only `open`
rounds may be read by readers, and `closed` ones keep the author's record.
Migration 0001's `rounds` had no rows, because no route could create one,
so the table is extended in place.

A manifest is `{ title, chapters, pictures, settings }`:

- each chapter is `{ id, title, position, words, sha256, size }`;
- each picture is `{ assetId, sha256, mediaType, size, width, height }`;
- `settings` is `{ feedback: "private", pdf: "disabled" }`.

A chapter part is the JSON `{ id, title, blocks }` of the chapter's reader
blocks. The app validates it strictly on reading. The author page keeps
an unfinished plan only in memory.
See [ADR 0046](adr/0046-publish-and-close-rounds.md).

### Round deadlines (beta reading ticket 06)

`service/migrations/0004_round_deadlines.sql` adds two nullable columns to
`rounds`: `closes_at`, the optional deadline, and `reopened_at`, when the
round was last reopened. Both are UTC timestamps in the `toISOString`
form, so they compare as text. Reaching a deadline changes no row: a round
whose state is `open` and whose `closes_at` is at or before the service
clock is reported as `closed`, with `closedAt` equal to its deadline.
Reopening sets `state` to `open`, clears `closed_at` and sets a new
`closes_at`, which may be null. No row of `versions`, `readers` or their
parts is touched by closing, extending or reopening.

The round summary (`sharedRoundSchema`) gains `closesAt` and `reopenedAt`.
The create request gains a required, nullable `closesAt`. Nothing changes
in the browser's storage.
See [ADR 0049](adr/0049-round-deadlines.md).

### Personal links (beta reading ticket 05)

`service/migrations/0003_readers.sql` adds `readers`. Each row holds a
reader UUID, display name, invitation time, unique SHA-256 credential hash
and a foreign key `(round_id, version)` to `versions`. The round index
supports invitation counts. Reading makes no writes to the service.

The reader uses `localStorage` under `beta-reading:<readerId>:<roundId>:<version>`
for the validated scrolling reader's preferences and semantic place.
The invitation secret, name, text and pictures are excluded. No writing
database, backup or transfer version changes.
See [ADR 0047](adr/0047-personal-links.md).

### Writing place (browser UI state)

The writing page keeps the author's place in `localStorage` under
`the-novel-way:writing-place:<bookId>` as JSON:
`{ chapterId, scrollY, cursors: { <chapterId>: { anchor, head } } }`, with
at most 50 cursors. It is validated with Zod on load and ignored when
missing or invalid. It is not part of the book: no schema version, backup,
transfer or restore point includes it.
See [ADR 0054](adr/0054-writing-page-opens-on-the-chapter.md).

### Writing view choices (browser UI state)

Focus mode, the goal line, whether Book details is open, and smart
punctuation are kept in `localStorage` under `the-novel-way:writing-view` as
JSON: `{ focus, goalLine, bookDetails, smartPunctuation }`, four booleans,
for every book on the device. A missing or invalid value reads as off, so
choices stored before a field existed keep working. Like the writing place,
it is not part of any book, backup, transfer or restore point. See
[ADR 0061](adr/0061-focus-mode-and-goal-line.md) and
[ADR 0066](adr/0066-writing-page-polish.md).

### General links (beta reading ticket 07)

`service/migrations/0005_general_links.sql` adds a nullable `pseudonym` to
`readers`. Existing personal invitations keep null. A partial unique index
keeps pseudonyms distinct within each round. The `general_links` table
stores a unique credential hash, positive reader limit and pause flag for
each (round ID, revision). The `current_general_links` view selects the
highest revision and counts readers with a pseudonym. A new link gets a
new row. Limit and pause changes advance the current row's revision.

The separate IndexedDB database `the-novel-way-general-readers` version 1
stores one credential per service URL and round ID in `identities`.
Each browser reserves its credential before asking for a place. The store
contains no author grants, names, invitations or shared content. No changes
to writing storage, backups or transfers. See
[ADR 0050](adr/0050-general-links.md).

### Access requests (beta reading ticket 08)

`service/migrations/0006_access_requests.sql` adds the `approval` flag to
`general_links`, defaulting to 0 for immediate entry. Each `access_requests`
row has a UUID, round ID, unique credential hash, self-reported name,
optional introduction (empty when omitted), request time and nullable
decline time. The `access_request_status` view reports pending, declined or
approved. Approval creates the reader with the same credential hash. Only
readers with a pseudonym count toward the general link's limit.

The existing general-reader database keeps the applicant's credential.
The browser stores no application text in the author's book or backups.
No local database migration is needed. See
[ADR 0051](adr/0051-access-requests.md).
