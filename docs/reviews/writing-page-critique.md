# Writing page design critique: open items

A design critique of the writing page on December 30, 2026 scored it 18 of
40 and recorded 60 findings (F1–F60). The full report is saved locally at
`.impeccable/critique/2026-12-30T07-46-36Z__src-features-book-writing-view-ts.md`,
which is not checked in. This file lists what is still open, so the work
can be picked up without that report.

The open items are now tickets in
[.scratch/writing-page-critique](../../.scratch/writing-page-critique/spec.md);
each ticket names the findings it covers.

Line numbers in the original report referred to the code before the fixes
on `feat/writing-page-fix-first`. They are left out here; file names still
point to the right place.

## Already fixed

- **All 12 "Fix first" items (F1–F12):** the chapter comes first, the
  writing place is remembered, the save bar stays in view and autosave
  retries, closed tabs no longer lock the book, the read-only notice sits
  above the text, preferences keep the last good value, dialogs keep typed
  text, chapter details no longer lock the page, the chapter switcher sits
  by the title, shortcuts work, and field edges meet 3:1. See ADRs 0052,
  0053 and 0054.
- **From the polish pass:** outlined header links (F38), the control font
  for tools (F39), one field style (F40), 44px buttons (F41), radios and
  checkboxes beside their labels (F43), Restore points and Storage in the
  page column (F44), a quieter focus edge on the text (F49) and the
  Bookshelf link's indent (F59).
- **Partly fixed:** taking control now returns focus to the text (part of
  F21).

## Tried and dropped

- **F48, room below the line being typed.** Setting ProseMirror's
  `scrollMargin` and `scrollThreshold` for the bottom edge also applies to
  clicks, so the page scrolled mid-click and a read-only marker click
  opened the wrong dialog. A fix needs a way to keep space only while
  typing, such as padding below the editor or scrolling from a typing
  handler.

## Saving, errors and recovery

- [ ] **F13** Save errors show raw system text such as
      "QuotaExceededError". Show a plain message with a next step.
      (`drain()` in `writing-session.ts`)
- [ ] **F14** Some fields save themselves and others wait for a button.
      Autosave valid fields, or show pending forms in the main status.
      (`book-details-view.ts`, `writing-goal-view.ts`,
      `chapter-organization-view.ts`)
- [ ] **F15** Changes to details, goals and chapter settings can't be
      discarded, and retyping the original value still counts as a change.
      Add Discard and compare values.
- [ ] **F16** A pending goal blocks chapter moves with a message that blames
      chapter text and notes. Name the form that is waiting and link to it.
- [ ] **F17** Two conflicting versions are shown in small boxes with no
      differences marked. Highlight changes, enlarge the boxes and add
      "Copy my draft".
- [ ] **F18** Four similar download actions. Offer one "Back up this book"
      action and put transfer and recovery files elsewhere.
- [ ] **F19** Every backup downloads as `the-novel-way.novelway`. Name it
      after the book and the date. (`backup-download.ts`,
      `recovery-download.ts`)
- [ ] **F20** The backup reminder sits far down the page. Show a quiet
      notice beside the save status when a backup is overdue.
- [ ] **F21** Focus is lost after Retry save and after moving a chapter.
      Focus the text after Retry save; after a move, focus the next move
      button and announce the new position.
- [ ] **F22** Screen readers hear every save twice, once for the chapter and
      once for notes. Use one announcer, for failures and recovery only.

## Chapters

- [ ] **F23** Remove chapter acts at once, and focus stays on the button.
      Name the chapter, show "Moved to trash" and focus an Undo button.
- [ ] **F24** Creating a chapter gives no feedback. Open the new chapter.
- [ ] **F25** New chapters land after the last act with no act. Insert after
      the current chapter, in its act.
- [ ] **F26** Moving a chapter across an act boundary can split an act.
      Change its act, or ask.
- [ ] **F27** Chapter list rows do nothing when clicked and don't mark the
      current chapter. Make rows open their chapter and show status and
      word count.
- [ ] **F28** Undo history is lost when switching chapters. Keep each
      chapter's history for the session. (`rich-writing-view.ts`)
- [ ] **F29** A book with no chapters shows "No chapters" and nothing else.
      Offer "Create a chapter" and "Restore from trash".

## Writing and notes

- [ ] **F30** No way to hide the tools and just write. Add a focus mode with
      title, text, status and word count.
- [ ] **F31** Pasting styled text from Word or Google Docs is refused. Drop
      unsupported styling, keep paragraphs and emphasis, and say what was
      removed. (`validatePaste` in `manuscript/paste.ts`)
- [ ] **F32** Adding a passage note scrolls the passage away. Keep notes in
      view beside the text and focus without scrolling.
- [ ] **F33** Passages with notes aren't marked in the text. Add an
      editor-only mark that opens the note.
- [ ] **F34** Goal progress is far from the writing. Offer a quiet line such
      as "60 words · 1,607 left today".

## Layout and consistency

- [ ] **F35** "Release editing control" is shown even with one tab open.
      Show it only when another tab wants to write.
- [ ] **F36** The take-control dialog speaks in system terms. Use "Write in
      this tab? The other tab will become read-only."
- [ ] **F37** Planning tools sit on the writing page; an empty idea board is
      about 2,100px tall. Give planning its own page.
- [ ] **F42** No action stands out as the main one. Use one solid green
      button per form or dialog, with the rest outlined.
- [ ] **F45** Wide screens gain nothing. Widen the page to about 72rem, keep
      the line length, and give the space to notes and chapters.

## Polish

- [ ] **F46** Book details always reopens expanded. Start closed and
      remember the choice.
- [ ] **F47** The formatting toolbar has no groups and takes three rows on a
      phone. Separate text, block, insert and history actions.
- [ ] **F48** Keep a few lines of space below the line being typed (see
      "Tried and dropped").
- [ ] **F50** Hide tools until they apply: the empty Pictures panel, the
      picture-note and undo-note buttons, and legacy recovery.
- [ ] **F51** Some panels touch. Use the same 16px gap everywhere, including
      below Writing goal.
- [ ] **F52** The footnote dialog is cramped. Match the citation dialog's
      576px width.
- [ ] **F53** "Heading 1" in the text is bigger than the chapter title.
      Scale manuscript headings below it.
- [ ] **F54** The heading outline skips levels. Fix the first level and add
      headings for Organize chapters, Idea board and Mind maps.
- [ ] **F55** Every book has the same tab title. Put the novel's title
      first.
- [ ] **F56** Quotes and dashes stay as typed. Offer optional smart
      punctuation.
- [ ] **F57** Boxes sit inside boxes. Use spacing and headings within panels
      instead of more borders.
- [ ] **F58** Help text lines reach 158 characters. Cap them near 70.
- [ ] **F60** On a phone, "Trash" floats between sections. Put more space
      above the heading than below.

## Not checked by the critique

Firefox beyond tab closing, real screen readers, a real storage-full
condition, real Word or Google Docs clipboard data, and interactions at
phone width.
