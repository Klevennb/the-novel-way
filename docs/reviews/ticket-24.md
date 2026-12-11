# Ticket 24 review

Reviewed December 10, 2026 against starting commit `483312a`. Spec:
`.scratch/the-novel-way/issues/24-named-mind-maps.md`. Decision:
[ADR 0023](../adr/0023-named-mind-maps-in-book-snapshot.md).

## Changes

- Book schema 11 adds `mindMaps` (maps and map trash) to the book snapshot.
  Each map is one validated tree: one central topic, parents in the same map,
  no cycles, unique node identities across every map, and no identity shared
  with an idea card. Chapter links must resolve. Removed branches and maps are
  kept with their descendants, sibling index, chapter links and layout state.
  Books with schemas 1–10 normalize to no maps without being rewritten.
- `src/features/brainstorming/`: model and validation (`mind-map.ts`),
  immutable commands (`mind-map-commands.ts`), branch operations
  (`mind-map-nodes.ts`), the committed-snapshot check
  (`mind-map-transition.ts`), a derived non-recursive layout
  (`mind-map-layout.ts`) and keyboard moves (`mind-map-moves.ts`). The
  board's trash-preservation check moved, unchanged in behavior, into the
  shared `trash-preservation.ts` so both features use it.
- `WritingSession.changeMindMaps` queues commands through the existing fenced
  save queue. Map changes add no activity and never enter manuscript
  projections, counts, the reader or print.
- The writing page mounts **Mind maps**. It provides a map chooser, new-map
  and rename forms, and a canvas. The canvas has SVG branches, drag-to-reparent
  (Escape and pointer cancellation cancel), background panning, pan and zoom
  buttons, and collapse toggles. It also provides an ARIA tree outline, a
  selected-node panel and map trash. Unsubmitted text joins the unsafe-work
  guard and the recovery download as `unprocessedMindMaps`. Rendering failures
  are contained in the section.
- Backups accept schema 11. JSON transfers accept schemas 8–11 and export 11.
  Database, document, word-count, backup-format and transfer-format versions
  are unchanged.
- `scripts/merge-coverage.mjs` adds the mind-map domain modules and
  `trash-preservation.ts` to the critical gate.

## Verification

- Unit: `tests/unit/mind-map.test.ts` covers map creation and naming,
  branch add, edit and move, illegal moves (the central topic, a node moved
  into itself or a descendant, a removed node or another map, and invalid
  indices), and collapse, viewport clamping and chapter links. It also covers
  branch and map removal and restoration in both orders, repeated cycles,
  tree invariants, a 3000-level map (validation, layout and removal), the
  transition preservation rules, keyboard structural moves and the layout.
  `tests/unit/mind-map-book.test.ts` covers schema 11 defaults, schema 10
  normalization without writes, recovery for cycles, unknown links and
  identities shared with cards, the session queue without activity or
  counts, failure then retry, read-only refusal, stable links through chapter
  removal, direct-save preservation, and backup and transfer round trips,
  including retained copies and schema 10 imports. The shared rich fixture
  now carries maps, so every existing backup and transfer round trip covers
  them. Existing tests in 12 files were updated for schema 11, mostly to remove
  `mindMaps` when building legacy books; none were weakened. All 355 unit
  tests pass. The mind-map domain modules have 96–100% statement coverage.
- Browser (`tests/browser/mind-maps.spec.ts`, Chromium and Firefox): a
  keyboard-only journey (outline navigation, Alt+arrow moves, collapse and
  expand, edit, reparent by select, chapter link, Delete, branch and map
  trash, rename, reload, reader exclusion); pointer drag-to-reparent with
  Escape cancellation, background pan and zoom persisting across reload;
  failed save with recovery download and retry; and read-only ownership
  preserving typed text.
- Full development browser suite: 374 passed, 0 failed. An earlier run had
  six failures because I edited source files while it was running. Vite
  reloaded modules that some tests had patched. All six passed when rerun in
  isolation, and the clean full run then passed completely.
- Offline (production build): the new browser-restart journey passes in both
  browsers. The offline suite had 35 passes and 1 failure: Chromium
  `offline-startup` "an available update waits…" timed out in `page.goto`
  after a service-worker update. In repeated runs it failed 2 times in about
  30 with this change and 0 times in about 28 on the base commit, and it
  never failed when run alone. This change does not touch the service worker
  or offline code. The cause is not established, so this is recorded as an
  unexplained intermittent failure, not as pre-existing.
- Merged coverage gate passes: 95.3% lines overall; critical code 94.85%
  lines, 90.09% branches, 93.94% functions.
- Strict TypeScript, ESLint, feature boundaries and the production build
  pass. The existing large print-bundle warning remains. Changed files pass
  Prettier. The repository-wide check reports 12 files I did not change.

## Limitations

- In a read-only tab, collapsed branches cannot be expanded. That changes
  saved layout state, so the tab needs editing control first. Panning and
  zooming still work locally.
- Restoring branches out of removal order restores every node, but sibling
  order can differ from the original.
- Node positions are derived from the tree. Authors cannot place nodes
  freely.
- No automated screen-reader check was run. The tree roles, levels, labels,
  focus and live announcements were checked through accessible-name and
  attribute queries.
