# 23: Organize ideas on a board or list

**What to build:** Develop book ideas as movable cards with connections and chapter links, using either a spatial board or an equivalent keyboard-accessible list.

**Blocked by:** 04: Write, save, and reopen a first chapter.

**Status:** ready-for-agent

**Completed:** 2026-12-10

- [x] Maintain one idea board per book with character, place, scene, and loose-idea cards containing stable IDs, titles, bodies, and saved positions.
- [x] Create/edit/remove labeled connections between valid card endpoints and link cards to stable chapter identities; chapter reordering never breaks links.
- [x] Offer board and list views with keyboard equivalents for every pointer/drag operation and meaningful empty/save/failure states.
- [x] Delete cards/connections reversibly, retaining affected endpoints, links, and ordering context for restoration; unavailable chapter targets are explicit rather than silently relinked.
- [x] Persist through application commands, validate external/persisted graph references, and keep card text out of manuscript counts and reader projections.
- [x] Test editing, movement, connections, stable chapter links, deletion/restoration, save failure, reopen, keyboard-only operation, and available backup/transfer round trips.
- [x] Run the formatter, lint, TypeScript checks, relevant automated tests and applicable browser journeys, and the production build; meet the project's coverage standards and update affected documentation. Extend available backup, JSON transfer, recovery, and offline checks for any newly persisted data or assets.

## Comments

### Implementation plan — December 10, 2026

This is a proposed implementation plan; implementation and acceptance verification have not started.

#### Scope and existing foundations

Implement one text-only idea board inside the existing writing workspace, with spatial and list presentations of the same saved data. Include card kinds, editing, movement, labeled connections, chapter links, persistent deletion/restoration, autosave and recovery. Named mind maps and copying nodes remain tickets 24 and 25.

Ticket 04, the declared blocker, is completed. The current implementation also provides chapter trash, fenced saves, full backups, JSON transfers and offline preparation. Reuse those facilities rather than introducing a second repository, editing owner or save queue.

Relevant implementation seams:

- `src/features/book/writing-book.ts`, `writing-validation.ts` and `writing-transition.ts`: book schema 8, legacy normalization, reference validation and preservation checks.
- `src/features/book/writing-session.ts` and `editing-workspace.ts`: serialized snapshot saves, revision/ownership fencing, failed-draft retention and recovery downloads.
- `src/features/book/writing-view.ts` and `src/app/writing.ts`: injected presentation ports, save scheduling, unsafe-work/navigation guards, backup preparation and replacement guards.
- `src/features/recovery/backup-codec.ts`, `transfer-codec.ts` and `book-transfer.ts`: version admission and complete snapshot transport, including retained copies.
- `src/platform/browser/writing-repository.ts`: transaction-time validation of the current and incoming snapshots.

Follow ADRs 0004, 0005, 0009 and 0014: retain losing drafts, validate ownership inside the write transaction, preserve removed entities, and validate imports completely before staged activation.

#### Proposed behavior and boundaries

- Use plain text for titles, bodies and connection labels. Preserve entered text; render through DOM text APIs. Rich text, pictures on cards and arbitrary HTML are outside this ticket.
- Use a scrollable spatial board with movable DOM cards and SVG connection lines. Keep rendering coordinates separate from domain records. Pointer movement has arrow/numeric-position controls in both presentations; connection endpoints use labeled selectors rather than requiring a drawn gesture.
- Use the cards array as deterministic list order, independent of spatial position. Provide Move up/down actions; persist that order and retain its context in trash.
- Keep the board usable when the manuscript has no live chapters. Chapter linking is optional.
- Put pure board types, validation, commands and recovery rules in `src/features/brainstorming/`. A narrow `content.ts` exposes the model/schema and pure operations to the book feature; `index.ts` exposes presentation contracts. The brainstorming feature receives chapter summaries and command callbacks through ports and does not import the book feature, preventing a runtime cycle.
- Mount through the existing writing workspace with the same `WritingSession`. The UI never calls IndexedDB. This avoids a new route and its separate editing-lifecycle wiring.
- Use native DOM/SVG for this bounded board. The main product plan proposes React Flow, but it is not installed and this ticket does not require a general graph editor. Record this scoped choice in the product plan; do not add a dependency unless implementation evidence establishes a need and its impact is explained first.

#### 1. Define the persisted model and compatibility rules

Add `ideaBoard` to book schema 9. It contains ordered live cards, ordered live connections and persistent card/connection trash. One embedded board per book requires no separate board identifier or object store.

| Record           | Proposed fields and rules                                                                                                                                                                                                                  |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Card             | Stable `id`, `kind` (`character`, `place`, `scene`, `idea`), `title`, `body`, `position: { x, y }`, unique `chapterIds`. Position values must be finite and within documented board limits.                                                |
| Connection       | Stable `id`, `sourceId`, `targetId`, plain-text `label` (empty means unlabeled). Treat source/target as stored endpoint identities; allow graph cycles. Reject self-connections; allow distinct labeled connections between the same pair. |
| Card trash       | Full card, original list index and removal instant. Retain its position and chapter links unchanged.                                                                                                                                       |
| Connection trash | Full connection, original index, removal instant and reason (`explicit` or `endpoint-removed`). Endpoints must still exist among live or trashed cards.                                                                                    |

Require unique card IDs across live/trash and unique connection IDs across live/trash. Active connections require two live endpoints; retained connections may refer to retained cards. Chapter links must resolve to live or trashed chapter identities. Trashed chapters display as unavailable with their retained title; they are never replaced by the chapter now occupying the same position. Unknown imported chapter/card IDs reject the snapshot into recovery rather than being dropped or guessed.

Normalize strict book schemas 1–8 to schema 9 with an empty board in memory. Preserve all original data and leave stored bytes untouched on load. Update the current omitted-picture version check, which currently permits only schema 8, to admit omitted pictures in both schemas 8 and 9 while still rejecting them in schemas 1–7. Update book creation and test fixtures consistently.

Keep database version 6, manuscript version 1 and word-count version 1 unchanged: the existing book snapshot can hold this additive field. Unsupported fields/versions or invalid graphs must preserve the original raw payload for recovery. No destructive migration is needed.

Tests: legacy normalization without writes, fresh-book defaults, valid live/trash graphs, duplicate identities, invalid kinds/coordinates, dangling endpoints, invalid chapter links, unknown fields/versions and schema-9 omitted pictures.

#### 2. Implement pure board commands and persistent restoration

Introduce a discriminated `IdeaBoardCommand` and immutable command handler for create/edit/move/reorder/remove/restore card, create/edit/remove/restore connection, and link/unlink chapter. Inject IDs and time; validate a complete candidate before returning it. Failed commands leave their input unchanged. Ignore no-op changes without queuing saves.

Removal/restoration rules:

1. Removing a card moves it and all live incident connections to trash atomically. Connections already in trash remain single records; deleting their other endpoint must not duplicate or rewrite them.
2. Restoring a card preserves its identity, text, links and coordinates, reinserting it at its original index clamped to the current list. Automatically restore only connections suspended by endpoint removal, and only once both endpoints are live.
3. A connection explicitly removed by the author stays removed when its endpoints return. Explicit connection restoration requires both endpoints live; otherwise report which card must be restored and leave trash intact.
4. Restoring never overwrites an existing identity or newer entity. Edits to live cards and other connections made since deletion remain intact. No permanent-delete or automatic trash expiry is introduced.
5. Chapter removal/restoration changes link availability by identity; it does not rewrite card links. Chapter reorder/rename updates their display from chapter summaries.

Add board transition checks invoked by `validateWritingTransition` inside the fenced repository transaction. Enforce preservation of removed cards/connections and immutable trash payload/context, allowing only the defined removal/restoration transitions. Board-only changes preserve manuscript documents, notes, chapter structure and writing activity exactly.

Tests: every command, invalid commands, input immutability, shared endpoints, both card-restoration orders, explicitly deleted connections, repeated delete/restore cycles, changed list context, identity collisions and preservation against direct malformed saves.

#### 3. Connect commands to the existing save and recovery flow

Add a small session command entry point that applies board changes to the latest in-memory book and uses the existing queue. Keep graph logic outside the already large session file. Expose only the contracts needed by app composition and the board UI.

Reuse `unsaved`, `saving`, `saved` and `failed` states, retry, read-only observation and editing takeover. A board change creates no writing activity and changes no manuscript word count. Do not coalesce across prose/activity snapshots; the current transition validator permits at most one new activity record per commit.

Keep drag previews local; enqueue one validated final position when a gesture completes. Canceling a gesture changes no persisted position. On ownership loss, cancel the preview, disable mutation and preserve any text forms. Do not emit a save for every pointer event.

Include board drafts with book/card/connection identity in `hasUnsafeWork` and recovery downloads. Pending create/edit forms must survive save errors and observer refreshes, and must never be applied to a different book or selection. Extend navigation, chapter switching where relevant, takeover, backup preparation and replacement guards to account for those forms. Accepted commands are already recoverable in the session snapshot; rejected/unsubmitted text needs its own recovery payload.

Tests: queued board/prose edits do not overwrite one another; failure followed by newer edits and retry saves the latest board; stale revisions/takeovers preserve losing drafts; recovery downloads include live/trash data and unsubmitted forms; imported/replaced books cannot receive an old form draft.

#### 4. Build equivalent board and keyboard-accessible list views

Create focused card form, connection controls, spatial presentation, list presentation and trash controls behind injected read/command/save ports. Mount them in `writing-view.ts`, sharing save scheduling, rendering subscriptions and cleanup. Put styles in a focused stylesheet using `src/shared/ui/tokens.css`.

Both presentations support selecting, creating and editing all card fields; numeric/step movement; chapter link/unlink; connection creation/label edits/removal; and card/connection restoration. Switching views preserves selection, unsaved fields and positions. Native scrolling exposes offscreen cards; selecting a card can reveal it on the board. The list describes connections by endpoint titles and labels without requiring interpretation of SVG lines.

Provide labels, visible focus, a predictable tab order and polite status announcements. Focus the new/restored card or an appropriate surviving control after removal. Reserve arrow keys for movement only when a move control is active, preserving text input and normal scrolling. Handle pointer cancellation and listener disposal explicitly.

Show useful empty-board and empty-trash prompts, unavailable chapter labels, read-only ownership information, validation errors, save failure with retry, and a feature-level rendering fallback that leaves manuscript/recovery controls usable. Preserve typed fields and focus during session refreshes rather than rebuilding the active form.

Browser tests in Chromium and Firefox: the full card lifecycle, pointer and keyboard movement, canceling a drag, list/board switching, connections and labels, chapter reorder/delete/restore, all keyboard-only operations, focus retention, empty manuscript, read-only ownership, failed saves and reload after successful save.

#### 5. Extend full backups, JSON transfer and staged recovery

Extend the backup manifest's accepted book schemas through 9. Keep existing ZIP formats 1–4 because the archive layout is unchanged; new packages declare schema 9. Validate every retained snapshot independently, including its graph and trash.

Keep JSON transfer formats 1–3, accepting supported book schemas 8 and 9 and exporting schema 9. Replace the schema-8-only assumptions in `transfer-codec.ts` and `createTransfer`. Check the declared schema against the raw active-book schema before normalization; do not let normalization hide a header mismatch. Keep format-specific reading/print admission rules intact. Existing schema-8 transfers gain an empty board; schema-9 transfers retain the whole board.

The snapshot-based codecs already carry book fields: preserve the board explicitly in fixtures and round-trip assertions, including live cards, labels, positions, ordering, chapter links, trash and retained recovery copies. Keep picture omission and recovery-history collision semantics unchanged. Reject invalid graphs before staging; failed validation, quota errors or activation preserve both the existing book and incoming file.

Tests: old/new packages and transfers, mixed-version recovery history, both picture source kinds, future versions, raw header mismatches, invalid graphs in active and retained copies, complete restore/re-export, and cross-browser transfer in both directions. Verify board text never enters manuscript counts, reader projections, print inputs or extracted PDF output.

#### 6. Verify real storage, offline behavior and coverage

Add focused unit suites for the model/commands, transition preservation, session integration and codecs. Extend actual IndexedDB/browser tests rather than mocking the persistence boundary. Add production offline coverage that creates/edits cards and connections, closes/reopens the browser with the server stopped using the established offline harness, and confirms saved board/trash restoration. No remote assets should be required.

Extend `scripts/merge-coverage.mjs` so the new brainstorming domain/validation/command modules participate in critical coverage; its existing critical matcher does not include this feature. Require at least 80% overall lines and 90% critical lines, retaining the existing critical function/branch gates and meaningful assertions.

Run focused tests during implementation, then the completion checks:

```sh
npx prettier --write <changed-files>
npm run format:check
npm run lint
npm run typecheck
npm run test:coverage
npm run test:browser
npm run coverage:merge
npm run build
npm run test:offline
```

Run coverage merging after development browser tests and before offline tests, since separate Playwright runs replace their output. Record actual results and any limitations; do not weaken existing tests or coverage gates.

#### 7. Update documentation and close acceptance criteria

Update `README.md`, `ARCHITECTURE.md`, `docs/data-model.md` and the board adapter choice in `docs/implementation-plan.md`. Document card/connection removal rules, unavailable chapter links, schema compatibility, keyboard operations and save/recovery behavior. Add an ADR for persistent graph restoration and its book-snapshot boundary once the implementation supports accepting that decision.

Keep ticket 24's trees and ticket 25's copy workflow separate. The public card-creation command should be reusable by ticket 25 without exposing presentation internals or introducing synchronized identities.

Check off this ticket only after its lifecycle, accessibility, data-preservation, transport, offline and build criteria pass. Capture final evidence and limitations in `docs/reviews/ticket-23.md` using the existing review convention. This planning change leaves status, completion and acceptance checkboxes unchanged.

### Implementation complete — December 10, 2026

Implemented as planned, using native DOM and SVG and adding no dependency. Book schema 9 embeds the board, with persistent card and connection trash. Results, intermittent failures elsewhere in the browser suite, and limitations are recorded in `docs/reviews/ticket-23.md`. Decision: `docs/adr/0021-idea-board-in-book-snapshot.md`.
