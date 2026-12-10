# Ticket 15 review

Reviewed December 9, 2026 against `ce620c1`. Originating spec:
`.scratch/the-novel-way/issues/15-json-book-transfer.md`. Decision:
[ADR 0014](../adr/0014-json-book-transfer.md).

## Defects found and fixed during implementation

**P2 - Hidden images still occupied space.** `.picture img { display: block }`
overrode the `hidden` attribute. An empty image box therefore stayed visible
beside the "file unavailable" notice from ticket 13, and beside the new
"not included" notice. A `[hidden]` rule now hides it.

**P2 - Region name collision.** A section titled "Book transfer (pictures not
included)" became a second accessible region whose name contains
"Pictures". The editor's Pictures panel was no longer uniquely findable by
name. The section is now titled "Book transfer", and "Pictures not included"
is stated in its text and controls.

**P3 - Recovery identity collisions were reported generically.** Both
replacement and transfer views now show the actionable collision message.

## Deliberate behavior changes

- Book schema 8; manifests and saved books declare 8. Tests asserting the
  current schema version were updated from 7.
- `BackupRepository` gains `history()`; `StageOptions.expected` accepts
  `null` (empty installation only).
- The replacement confirmation dialog's title and confirm label now depend
  on whether a template or a transfer replaces the book; the template path
  keeps "Start the new book?" / "Start new book".
- "Book settings" is interpreted as the side panels: a new "Book transfer"
  panel sits beside "Book backup" and "Start another book". It is available
  during onboarding (import only) and while a book is open.

## Verification

- Unit: `tests/unit/book-transfer.test.ts` covers:
  - export of live, trashed and retained pictures, with no bytes, URLs or
    references;
  - an unchanged source snapshot;
  - round trip and re-export;
  - full backups of transferred books;
  - rejection of truncated, non-UTF-8, foreign, future, older, oversized,
    deeply nested, inconsistent, stored-reference and duplicate-history
    files;
  - summaries;
  - history reconciliation;
  - the import orchestration.

  `tests/unit/omitted-pictures.test.ts` covers the single-source rule, caption
  counts, the schema 8 gate, projections, editor round trip, reattachment and
  undo, and the panel wording.

- Browser (Chromium and Firefox):
  - `book-transfer.spec.ts` exports in one engine and imports into a fresh
    profile of the other: Chrome to Firefox under the chromium project,
    Firefox to Chrome under firefox. It checks the preview, the
    omitted-picture notice and summary, the notes, activity unchanged and no
    stored assets. It then reattaches with the same identity and notes,
    reloads, and re-exports. It also covers source pictures left unchanged,
    damaged and foreign files, nothing fetched, and import over a book
    through a checked backup, including the cancel path. A JSON file does
    not satisfy the full-backup check.
  - `book-transfer-handoff.spec.ts` covers ten fault scenarios: faults at
    each handoff point, quota, an interrupted stage, a book created
    meanwhile, and an edit after verification. Each keeps the stored book
    intact and then retries cleanly with history and no new activity.
  - `offline-transfer.spec.ts` runs export, import over the book and
    reattachment against the production build with the network off.
- Full suite: unit 174 passed. Browser: 241 of 242 passed. The failure was
  `backup-failures.spec.ts:62`: a source edit made during the run reloaded
  the dev server's page. It passed twice in each browser on rerun, together
  with the transfer journeys. Offline: 24 of 24 passed. `coverage:merge`
  passed (critical code 94.2% lines, 89.8% branches). The production build,
  strict TypeScript and lint/boundaries passed.

## Limitations

- No production print artifacts exist yet. Import activates a new dataset
  and reopens, so nothing derived survives; ticket 17 must key artifacts to
  the dataset and revision.
- Export refuses transfers above 128 MiB, but that path is not tested
  because the fixture would be very large.
- Reattachment never matches files automatically. It only reports whether
  the chosen file's hash equals the omitted one.
- Unit tests must run from a path with an uppercase drive letter (`C:\`). A
  lowercase `c:` working directory makes Vitest load test modules twice and
  report "failed to find the current suite". This is a pre-existing
  environment issue, not caused by this ticket.
- `prettier --check .` reports files outside this change that are already
  formatted differently, or only checked out with CRLF line endings.
