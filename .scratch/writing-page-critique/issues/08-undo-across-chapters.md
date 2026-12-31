# 08 — Keep undo across chapter switches

**What to build:** Switching chapters clears undo, so earlier edits can't be undone after coming back. Keep each chapter's history for the session. (F28)

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**Completed:** 2026-12-30

- [x] Keep each chapter's ProseMirror state, including history, when switching away, and restore it when switching back during the same page session.
- [x] Drop a kept state when its chapter changes elsewhere, for example after a takeover or restore, so undo never applies to text it didn't come from.
- [x] Keep memory bounded, for example by dropping the oldest histories past a limit.
- [x] Browser tests cover undo after switching back, and a chapter changed in another tab.
