# 03 — Keep reading, printing, and progress bound to their book

**What to build:** Reading, print/PDF, and writing-progress views consistently show the selected book and keep their settings separate from other local entries, including copies with the same portable identity.

**Blocked by:** 01 — Introduce explicit book identity alongside existing storage.

**Status:** ready-for-agent

**Completed:** 2026-12-18

- [x] Migrate reader, print, and progress composition to explicit local entry context while retaining compatibility with the existing single-book UI until ticket 04.
- [x] Carry the selected entry through links between writing, reader, print, and progress; opening another entry elsewhere cannot retarget an already-open view or pending PDF request.
- [x] Key reading positions and print preferences by local entry identity. Preserve the existing book's values during migration and support distinct values for two copies with the same portable book ID.
- [x] Read-only views do not claim writing ownership or change authoring revisions. PDF generation and progress calculations continue to use canonical book projections and established counting/layout logic.
- [x] Unsupported, missing, or incompatible content yields an actionable preserved-data state rather than falling back to a different book.
- [x] Unit/application and browser tests verify entry identity across navigation, independent reading/print settings, delayed PDF work, and unchanged writing ownership. Existing reader/print/progress regression journeys remain green.
- [x] Update relevant documentation and run formatter, lint/boundary checks, type checking, and production build.

## Comments

**2026-12-18** — [ADR 0029](../../../docs/adr/0029-entry-bound-book-views.md)
records how explicit links carry entry IDs and how original-slot settings
remain readable. The two-copy browser journeys check PDF text, independent
settings, delayed reading positions, backup restoration and unchanged
authoring records. Missing explicit selections cannot fall back to another
entry. Fixed pages wait for the reader to open, and cancelling PDF startup
waits for its worker to close.

Formatting, lint, boundary and type checks, 461 unit tests and the production
build passed. The initial 138-case regression run had six failures. All six
passed in the 32-case focused rerun. The 22-case recovery and entry run also
passed in Chromium and Firefox.
