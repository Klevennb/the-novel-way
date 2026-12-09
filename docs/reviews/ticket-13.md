# Ticket 13 review

Reviewed December 9, 2026 against `bc2116a` plus the uncommitted ticket 12
work. Originating spec:
`.scratch/the-novel-way/issues/13-manuscript-pictures-and-notes.md`. Decision:
[ADR 0012](../adr/0012-manuscript-pictures.md).

## Defects found and fixed during implementation

**P1 - Quota failures were reported as generic errors.** IndexedDB's
`QuotaExceededError` reaches the upload dialog wrapped by Dexie, so the
dialog said "could not be stored" instead of explaining storage and backup.
The message check now looks through wrapped causes. Regression tests:
`tests/unit/picture-editor.test.ts` (wrapped quota errors) and the browser
quota journey in `tests/browser/pictures.spec.ts`.

**P2 - The size pre-check read the whole file.** Rejecting oversize uploads
first allocated their bytes; `checkPictureSize` now rejects by length alone.

**P2 - Upload races.** An upload that finished after the author switched
chapters or lost editing control could insert into the wrong place. The panel
rechecks chapter identity and editability after the asset commits; the asset
remains stored but unreferenced.

**P2 - WebP and JPEG parsing.** A length guard rejected small valid lossless
WebP files, and JPEG scanning had to skip fill bytes and parameterless markers.
Both are covered by fixture tests in `tests/unit/picture-format.test.ts`.

**P3 - Move boundary.** Disabling Move up/down by block index disagreed with
the editor's own move result; the buttons now report "already at the edge"
from the command's outcome.

## Deliberate behavior changes to earlier tests

- Assertions of book schema 6 after normalization or commit now expect
  schema 7 (unit: chapter-note-compatibility, formatted-writing,
  onboarding-session, passage-notes, writing-session; browser:
  chapter-note-legacy-restore, chapter-note-persistence).
- `writing-session` previously asserted that a placeholder was refused; that
  is now valid content, so the test refuses an undescribed picture instead.
- `backup-validation` derives sizes from the exported limit constants
  instead of the old literal 16/32 MiB and 256-entry values.
- Browser specs that mount the writing view pass a `BrowserPictureLibrary`,
  now a required port; their note-panel stubs gained the picture ports.

## Standards

- AGENTS.md §3: `writing-view.ts` (≈420 lines) was already over the
  300-line soft limit and gains thin picture delegation; `manuscript/session.ts`
  grows from ≈315 to ≈390 with picture commands that delegate to
  `picture-commands.ts`. Splitting the session's command surface is the
  natural next step. New modules
  stay under 300 lines; the picture panel (≈290) is the largest.
- No new dependency. Database version 4 is additive; no destructive
  migration.

## Limitations

- Assets are never deleted. Replaced, removed or failed-to-place pictures
  keep their bytes until reclamation (ticket 26).
- Each committed field change (alt, caption, width) is its own undo step.
- Recovery JSON downloads name pictures by asset ID only; their bytes are in
  browser storage and in full backups, not in the recovery file.
- Full backups are built and read in memory, which is why the limits are
  256 MiB compressed and 384 MiB expanded.
- Decoding relies on the browser. Firefox decodes some corrupt image data
  (for example a damaged zlib stream) instead of rejecting it; the original
  bytes are kept unchanged either way, and headers are validated first.
- JSON transfer with omitted pictures is ticket 15; reader and PDF rendering
  of pictures follow with those features.

## Executed validation

All checks ran on the final source. After them, the only changes were these
documents and adding the pure media modules to the coverage merge's list of
files that prefer unit coverage; the merge was rerun afterwards.

- ESLint with boundary/cycle checks, strict TypeScript, Prettier and 140 unit
  tests passed. The production build passed with the existing large-chunk
  warning.
- All 196 development browser checks passed in Chromium and Firefox. These
  include five new picture journeys: keyboard authoring, filling a
  placeholder and replacing its file, rejected and quota-failed uploads,
  asset-reference enforcement, and a cross-browser full backup with a
  picture note and a trashed picture.
- All 22 production offline checks passed, including adding a picture,
  backing it up and restoring it without a network.
- Combined coverage: 95.09% lines and 89.64% branches overall; critical code
  at 95.9% lines, 93.69% functions and 90.19% branches.
- Before the final media coverage mapping, `image-format.ts` was measured only
  through browser V8 coverage (66.7% lines), even though its unit coverage is
  100%. Like the other pure domain modules, it now takes unit coverage.
