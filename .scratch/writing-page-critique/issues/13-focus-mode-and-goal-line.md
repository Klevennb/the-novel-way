# 13 — Add a focus mode and a goal line

**What to build:** Notes, pictures and twelve formatting buttons are always shown, and goal progress is far from the text. (F30, F34)

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**Completed:** 2026-12-31

- [x] Add a focus mode that shows only the chapter title, text, save status and word count, with a visible way out and a keyboard shortcut.
- [x] Failures still show the full save bar in focus mode.
- [x] Offer an optional quiet goal line near the text, such as "60 words · 1,607 left today", using the existing goal rules.
- [x] Remember both choices per device, like the writing place.
- [x] Browser tests cover entering and leaving focus mode, a failed save inside it, and the goal line.

## Comments

2026-12-31 (agent): Implemented on `feat/focus-mode-goal-line`
([ADR 0061](../../../docs/adr/0061-focus-mode-and-goal-line.md)). The way in
and out is the last of the save bar's actions, which stays in view while the
chapter scrolls; Ctrl+Shift+F (⌘⇧F) matches Google Docs. The goal line is
switched on in Book details → Writing goal. "Words today" matches Writing
progress; "left today" is measured from today's opening count, as the daily
target is. Both choices are kept per device, for every book.
