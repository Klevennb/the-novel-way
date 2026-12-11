# Ticket 25 review

Reviewed December 11, 2026 against `main` (`7a9a357`). Spec:
`.scratch/the-novel-way/issues/25-copy-map-node-to-board.md`.

## Standards

Independent review found no documented-standard violations. One minor
Duplicated Code smell in browser failure injection was resolved by extracting
`failBookWrites` within the test file.

## Spec

Independent review found no missing requirements, incorrect behavior or scope
creep. Browser and coverage verification are recorded below.

## Behavior

The selected-node button copies saved title, body and chapter identities into
an independent idea card through the existing fenced save queue. Pending node
edits must first be saved or discarded. Pending or failed saves disable copying;
retrying persistence saves the already-created card. A rejected command leaves
the book unchanged. No persisted schema or backup/transfer format changes.

## Verification

- All 357 unit/integration tests pass (`npm run test:coverage`).
- All five mind-map browser journeys pass in Firefox; the copy journey
  includes a failed save, disabled repeat action, retry, board/list rendering,
  independent node editing and reopening.
- Production offline restart passes in Chromium and Firefox with the copied
  card retained while the source map continues to change.
- TypeScript, ESLint, feature boundaries, production build and changed-file
  Prettier checks pass. The build retains the existing large PDF chunk warning.
- Repository-wide Prettier reports 55 untouched files. These were not reformatted.
- Initial sandboxed Firefox runs crashed before interactions; the same journeys
  pass with unrestricted browser execution. An exploratory broader run was
  stopped and restarted outside the sandbox for the same reason.

- Full Chromium browser suite: 189 passed, no failures (including cross-browser
  backup/transfer journeys). Targeted Firefox: 5 passed. Offline: 2 passed.
- Combined coverage gate passes: 95.15% lines overall; critical code 94.55%
  lines, 90.05% branches, 93.94% functions.
