# Focus mode and a goal line, remembered per device

Accepted December 31, 2026 for writing-page ticket 13 (critique F30, F34).

The writing page always shows the header, twelve formatting buttons, the
notes and chapter list, the planning tools and the backup panels. Goal
progress is only in Book details, far below the text, or on Writing
progress.

## Decision

- **Focus mode** hides everything but the chapter title, the text and the
  save bar's status and word count. The page marks itself
  `data-focus="on"` and `writing.css` hides the rest; nothing is removed
  from the page, so drafts in hidden panels are kept.
- Its button, **Focus mode** / **Leave focus mode**, is the last of the save
  bar's actions. The save bar stays in view, so the way out never scrolls
  away. Ctrl+Shift+F (⌘⇧F) toggles it anywhere on the page: the keys Google
  Docs uses to hide its menus. An open dialog keeps the page as it is.
- A failed save, an error or a conflict marks the save bar
  `data-trouble`, which brings back all of its actions at full width. The
  read-only notice and the conflict view are never hidden.
- Focus mode waits, and its button is hidden, while the text is not shown:
  a failed editor, Citations, or a book without chapters. The whole page
  and its recovery stay in reach then.
- Showing a passage's note (a click on its mark, or Ctrl+Alt+M) leaves
  focus mode, because the note is beside the text.
- **The goal line** is an optional line between the chapter title and the
  text, such as "60 words today · 1,607 left today". Today's words are net
  growth today, the same figure as Writing progress. What is left is the
  daily target minus the words since today's opening count (the goal's
  baseline when it was saved today), so it follows the goal rules of
  `writing-goal.ts`. It is not a live region, since it changes with every
  word. It is switched on in Book details → Writing goal.
- Both choices are kept in `localStorage` under `the-novel-way:writing-view`,
  for every book on this device, like the writing place (ADR 0054). They
  are never part of a book, its backups or transfers.

## Consequences

- Focus mode is a per-device habit, not a per-book one.
- The formatting toolbar is hidden in focus mode; its keyboard shortcuts
  still work. Pictures and citations need focus mode to be left first.
- Saving a goal the same day changes what is left but not today's words, so
  the two parts of the line do not always add up to the daily target.
- `tests/browser/focus-mode.spec.ts` covers entering and leaving by button
  and shortcut, remembering across reloads and tabs, a failed save inside
  focus mode, the goal line, and a note leaving focus mode.
  `tests/unit/focus-and-goal-line.test.ts` covers the line's wording and
  counts, the stored choices and the shortcut.
