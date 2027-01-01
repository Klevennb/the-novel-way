# Keep saving after a failure, and keep failures in view

Accepted December 30, 2026 after the writing page critique. Chapter details,
Book details and the writing goal now save as typed
([ADR 0063](0063-page-forms-save-as-typed.md)).

Autosave used to stop after one failed save. Later edits stayed in the
session's queue but were never written until the author found Retry save,
which sat beside the editor, often thousands of pixels from where they were
working. Typing on happily after a storage hiccup left the book unsaved.

## Saving resumes on its own

The writing view now owns one autosave scheduler (`autosave.ts`). Every
change still saves after a 300 ms pause, including after a failure. A
failed save is also retried after 5, 15 and 30 seconds, then once a minute
until one succeeds. Retry save stays as the immediate, explicit choice.

Retries need no new safety rules. The session queue keeps each change until
the repository commits it, and every save still checks the captured owner,
generation and revision ([ADR 0004](0004-fenced-editing-control.md)). A retry
writes exactly what Retry save would. Read-only tabs and ownership or
revision conflicts are never retried: they need the author's decision, and
the session refuses to save them anyway.

The first wait is five seconds, not one, because each attempt announces
"Saving…" and then "Save failed" to screen readers.

## The save bar stays in view

Save status, the word count, the error, Retry save and Download recovery
copy now live in one bar that stays at the top of the window while the
author scrolls the book. A failure turns it Correction Red. `#save-status`
remains the page's only live status, so announcements are not doubled. The
page reserves scroll padding so a focused control never sits beneath it.

## Entered text survives dialogs and half-typed forms

The same review found three ways to lose or be blocked by entered text.
They share the principle that closing or leaving never discards typing:

- Footnote and picture dialogs refuse Escape on keydown while they hold
  entries. Browsers may ignore a cancelled `cancel` event after repeated
  presses, so the guard does not rely on it, and a close that still gets
  through reopens the dialog with its entries (`shared/ui/dialog-guard.ts`).
- Chapter details apply when focus leaves their field, so a typed title no
  longer disables chapter switching or holds the page. Switching chapters
  applies them first. An empty title, which cannot be applied and holds no
  text, is dropped; any other refused change keeps the switch and names the
  field, with a Discard button. A name typed for a chapter or act not yet
  created never holds the page, but recovery copies still carry it.
- An empty or out-of-range writing preference is unfinished input, not an
  error: the last good setting stays in use and a message names the range.
