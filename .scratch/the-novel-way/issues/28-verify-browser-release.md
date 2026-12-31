# 28: Verify the complete browser release

**What to build:** Demonstrate a coherent first browser release of The Novel Way with preserved author content, consistent pagination, and verified offline behavior in Chrome and Firefox.

**Blocked by:** 01: Validate editor fidelity and note anchors; 02: Validate shared PDF pagination; 03: Validate transactional browser storage; 04: Write, save, and reopen a first chapter; 05: Protect writing across tabs and navigation; 06: Download and restore a full book backup; 07: Reopen and write offline; 08: Keep private chapter notes; 09: Create a book from a starting template; 10: Organize and recover chapters; 11: Write formatted prose with personal writing settings; 12: Attach notes to passages; 13: Place and annotate manuscript pictures; 14: Start another book without losing the current one; 15: Transfer a book through JSON; 16: Read responsive scrolling chapters; 17: Generate and export the configured print layout; 18: Include optional front matter; 19: Read fixed pages and switch reading modes; 20: Inspect daily and chapter writing progress; 21: Follow an optional adaptive writing goal; 22: See print page counts in progress; 23: Organize ideas on a board or list; 24: Explore ideas in named mind maps; 25: Copy a mind-map node to the idea board; 26: Recover earlier work and manage retention; 27: Handle storage pressure, migrations, and application updates safely.

**Status:** ready-for-agent

**Completed:** 2026-12-31

- [x] Run complete journeys from all templates through writing, formatting, passage/picture notes, chapter organization/recovery, both reader modes, goals/progress, idea board/maps, copy-to-board, full backup/restore, and verified book replacement.
- [x] Run JSON transfer between isolated Chrome and Firefox profiles in both directions with every authoring feature, retained history, and omitted pictures; verify source images remain unchanged and imported note anchors stay valid.
- [x] Exercise full-backup restoration across browsers, interrupted saves/restores/migrations, simultaneous tabs, storage pressure, stale print races, and unknown content; no unresolved content-loss or PDF-consistency defect is releasable.
- [x] Verify production builds offline, including previously unopened reading routes, fonts, image derivatives, editor/PDF workers, recovery actions, and application-update handling.
- [x] Check reader/title/contents/settings layouts at 360, 390, 768, and 1024 CSS pixels plus desktop; verify keyboard-only flows, focus, text scaling, contrast, reduced motion, touch targets, and PDF text/annotation layers.
- [x] Assert private text is absent from reader projections and PDF text/metadata; confirm viewer/export bytes match and chapter plus front-matter page counts equal the total for each tested layout.
- [x] Measure typing responsiveness during pagination, startup/reopen time, memory cleanup, and backup size with the validated 50,000-word illustrated and 150,000-word stress fixtures; fix measured bottlenecks and document actual limits.
- [x] Execute formatting, lint, strict type checks, unit/integration suites, full browser journeys, and production build; achieve at least 80% handwritten line coverage and 90% critical domain/persistence coverage with meaningful branch assertions.
- [x] Review the final changes for architectural boundaries, duplicated logic, missing error/empty states, and unjustified placeholders; synchronize setup, architecture, data-model, and accepted-decision documentation.
- [x] Provide a manual recovery checklist and evidence of actual checks and limitations. Preserve the agreed browser-only scope without adding accounts/cloud sync, a book library, desktop packaging, or unsupported export formats.

## Comments

2026-12-11 (agent): Implemented and verified on `feat/28-verify-browser-release`.
Evidence, measurements and limits are in `docs/reviews/ticket-28.md`, and the
recovery checklist is in `docs/recovery-checklist.md`. The fixes cover typing
latency on long books (ADR 0026), a fixed-viewer memory leak, touch targets,
overflow at doubled text size and the date-field focus ring. One item stays
open before release: a Firefox content-process crash seen only through a
Playwright label locator after a JSON import. It needs a manual check in stock
Firefox with a screen reader. Completion is left for the maintainer to mark.

2026-12-26: The [follow-up report](../../../docs/reviews/bookshelf-release.md)
records a fresh reproduction with exact and partial labels, successful
role and keyboard checks, and a synthetic transfer for manual testing.
The desktop inspection timed out before Narrator could start. Keep open
for stock Firefox verification and maintainer sign-off.

2026-12-31: The maintainer's Narrator check in stock Firefox found idle pages
re-announcing live regions every two seconds (cover status and goal summary
on the writing page). Fixed on `fix/quiet-live-regions`; see the
[release report](../../../docs/reviews/bookshelf-release.md). The chapter
notes steps still need to be repeated with Narrator after the fix.

2026-12-31: After #58 merged, the maintainer repeated the chapter notes steps
with Narrator in stock Firefox 155.0.1 (Windows 11 build 26300.10251) and
reported that they passed. Signed off; see the
[release report](../../../docs/reviews/bookshelf-release.md).
