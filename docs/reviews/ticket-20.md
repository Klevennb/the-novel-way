# Ticket 20 review

Reviewed December 10, 2026 against starting commit
`47057f9dd4da6dde8361d3816814acc0306fde3d`. Spec:
`.scratch/the-novel-way/issues/20-writing-progress-summaries.md`. Decision:
[ADR 0019](../adr/0019-derived-writing-progress.md).

## Scope decision

The author explicitly confirmed that earlier chapter-version recovery stays
in ticket 26. Ticket 20 reports existing writing, chapter removal and chapter
restoration history. Ticket 26 must add its recovery activity classification
and label alongside its version-restore workflow. No schema or stored data
was changed here.

## Changes

- A pure progress projection counts current live chapters with the shared
  counter and groups recorded operation deltas by date, chapter and kind.
  Negative values remain signed. Captured chapter names keep removed material
  interpretable; current chapter rows retain independent status/word targets.
- The read-only progress page displays saved totals, today's net growth,
  reporting timezone, optional goal, accessible SVG bars and equivalent daily
  and chapter tables. Empty, unreadable and failed-refresh states remain useful.
- Restored snapshots are compared by report content as well as identity and
  revision, so a reused revision cannot leave old counts on screen.
- App composition owns the load/clock and change-watching ports. Cached-page
  returns resume refreshing, while leaving the page releases its listeners.
  The writing page's existing navigation guard covers the progress link.
- Hashed offline preparation includes the new route, scripts and stylesheet.
  Backups and transfers continue carrying existing activity, without persisted
  counters or an import-as-writing operation.

## Standards

Parallel standards review: **0 material findings**, no judgement smells
requiring changes. Domain projection remains independent of UI/storage;
presentation uses injected ports and existing public boundaries.

## Spec

Parallel spec review: **0 findings under the author-confirmed scope**.
The initial chapter-version recovery question is resolved by keeping it in 26. The current reporting behavior covers shared word counts, dated growth,
structural adjustments, history preservation, accessible tables/charts and
empty states.

## Verification

- Unit suite with coverage: **266 passed across 38 files**. New tests cover
  +800/-300, counter inclusions/exclusions, empty history, movement between
  chapters, formatting, undo/redo, structural removal/restoration and history
  retained through full backup and JSON transfer codecs.
- Focused browser journeys: **11 passed in Chromium and 11 in Firefox**.
  Real IndexedDB saves test midnight, both DST transitions, rollback/retry,
  idempotence, fixed-timezone rejection, structural changes, chapter transfers
  and captions. UI checks include signed chart/table agreement, historical
  chapter names, same-revision replacement, cached-page resume, storage errors,
  goal/no-goal states, phone layout and writing navigation.
- Production offline progress journey passed in Chromium and Firefox: first opening offline, reading
  saved counts, returning to writing, explicit editing-control takeover,
  saving changes offline and reopening/reloading progress.
- The desktop progress screen was rendered and inspected visually.
- Initial offline test failure was a missing editing-control takeover after
  returning to a new writing page. The test now follows the existing explicit
  ownership workflow; production ownership rules were not weakened.
- Firefox's earlier pre-page crash occurred under restricted execution;
  the same checks pass outside the workspace execution sandbox,
  without disabling Firefox's own sandbox or changing application code.

- Combined unit/browser coverage passes the repository gate: **94.68% lines /
  88.01% branches overall**; critical editor/persistence code **94.27% lines /
  89.52% branches**. The progress calculation module has **97.29% line
  coverage**.
- Strict TypeScript, lint, feature-boundary checks, production build and
  changed-file formatting pass. The existing large PDF-bundle build warning
  remains. Repository-wide `format:check` reports **65 unchanged files**;
  unrelated formatting was not included in this feature.

- Final full browser suite: **340 passed in Chromium and Firefox**, using
  two isolated test workers. This includes existing backup, transfer, writing,
  reading and print journeys as well as ticket 20's checks. No test was removed,
  disabled or weakened.
- Final offline progress checks: **1 passed in Chromium and 1 in Firefox**.
