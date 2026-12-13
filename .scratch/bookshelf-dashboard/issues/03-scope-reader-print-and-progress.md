# 03 — Keep reading, printing, and progress bound to their book

**What to build:** Reading, print/PDF, and writing-progress views consistently show the selected book and keep their settings separate from other local entries, including copies with the same portable identity.

**Blocked by:** 01 — Introduce explicit book identity alongside existing storage.

**Status:** ready-for-agent

- [ ] Migrate reader, print, and progress composition to explicit local entry context while retaining compatibility with the existing single-book UI until ticket 04.
- [ ] Carry the selected entry through links between writing, reader, print, and progress; opening another entry elsewhere cannot retarget an already-open view or pending PDF request.
- [ ] Key reading positions and print preferences by local entry identity. Preserve the existing book's values during migration and support distinct values for two copies with the same portable book ID.
- [ ] Read-only views do not claim writing ownership or change authoring revisions. PDF generation and progress calculations continue to use canonical book projections and established counting/layout logic.
- [ ] Unsupported, missing, or incompatible content yields an actionable preserved-data state rather than falling back to a different book.
- [ ] Unit/application and browser tests verify entry identity across navigation, independent reading/print settings, delayed PDF work, and unchanged writing ownership. Existing reader/print/progress regression journeys remain green.
- [ ] Update relevant documentation and run formatter, lint/boundary checks, type checking, and production build.
