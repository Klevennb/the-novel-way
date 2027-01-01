# 15 — Mark one main action per form and dialog

**What to build:** Cancel and confirm look the same everywhere. Give each form and dialog one Primary button, with the rest outlined. (F42)

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**Completed:** 2026-12-31

- [x] Use DESIGN.md's Primary button (solid Pine Ink) for exactly one action per form or dialog on the writing page; every other button stays outlined.
- [x] Use the Danger style only to confirm permanent removal, as DESIGN.md's Red Means Loss rule says. Moving a chapter to Trash is reversible and stays outlined.
- [x] Update DESIGN.md's Known Gaps for the writing page.
- [x] A browser check confirms each dialog on the writing page has one main action, and release accessibility checks still pass.

## Comments

2026-12-31 (agent): Implemented on `feat/one-main-action`. Each writing-page
form and dialog marks its main action `data-main` (solid Pine Ink in
`writing.css`); the three permanent removals in Storage and Restore points
are `data-danger`. Backup restore and book replacement keep a retained copy,
so they are green, not red. `tests/browser/main-actions.spec.ts` reads
computed styles: every dialog and form has exactly one solid button, red
only for permanent removal, and nothing else on the page is solid except
pressed toggles and the open chapter.
