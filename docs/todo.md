# Project TODO

A running list of planned features, improvements, bugs,
and technical debt.

## Planned Features

- [ ] **Citation & Footnote System**
  - [ ] Create a dedicated citations and references page.
  - [ ] Support adding, editing, and deleting citations.
  - [ ] Support external URLs, books, articles, and other sources.
  - [ ] Allow citations to be referenced from within chapters.
  - [ ] Add inline footnote markers (*, †, ‡, §) and
        numbered superscripts (¹, ², ³).
  - [ ] Make footnote markers clickable, linking to their
        corresponding citation or footnote.
  - [ ] Allow navigation back to the original reference.
  - [ ] Automatically manage footnote numbering and ordering.
  - [ ] Preserve citations and footnotes when exporting
        the manuscript.

## Enhancements

<!-- Improvements to existing functionality. -->

## Bugs

<!-- Known issues that need to be resolved. -->

- [ ] **Chromium browser tests failing on `main`**
      (found 2026-12-21 at `587ae9d`; they fail the same way when run alone)
  - [ ] `chapter-note-command-recovery.spec.ts:98`: "writing navigation and
        recovery include rejected raw notes even after the save queue
        settles". `getByRole("link", { name: "Bookshelf" })` matches two
        links (strict mode violation) at line 166.
  - [ ] `fixed-reader.spec.ts:253`: "mode round trip preserves a nonzero
        offset on a later page despite duplicate block IDs". The expected
        nonzero offset is 0 at line 293.
  - [ ] `print-recovery.spec.ts:159`: "the print page fits a 360px / 1024px
        screen with usable controls" (both widths). The expected control is
        not focused at line 200.
  - [ ] `reader-position.spec.ts:96`: "reopens at the remembered block and
        offset in the same chapter". The reopened place does not match
        `{ chapterId: "c2", blockId: "c2-p30", blockIndex: 29 }` at line 110.
  - [ ] `reader-position.spec.ts:154`: "restores the nearest surviving place
        after content changes". The place does not match
        `{ blockId: "c1-p20" }` at line 166.
  - [ ] `reader-recovery.spec.ts:22`: "full backups and book transfers carry
        the reader's settings and place". The restored position differs by
        more than 1 at line 92.
- [ ] **Chromium browser tests that fail only in the full suite**
      (found 2026-12-21; each passes when run on its own or in a smaller set)
  - [ ] `book-replacement-handoff.spec.ts:174`: "an edit arriving
        before-activation invalidates verification and is preserved".
        `page.evaluate` loses its execution context to a navigation at
        line 179.
  - [ ] `multiple-books.spec.ts:128`: "concurrent setup and edits are
        independent and a delayed stale save cannot follow takeover". Status
        never shows "Saving" at line 164.
  - [ ] `passage-notes.spec.ts:114`: "a failed save keeps prose and
        attachments together until retry". The recovered note anchor does not
        match at line 146.
  - [ ] `writing-navigation.spec.ts:203`: "choosing stay cancels an earlier
        save-and-continue navigation request". Clicking "Read book" fails at
        line 230.
  - [ ] `writing-tabs.spec.ts:89`: "navigation during a save waits for its
        commit before leaving". `getByRole("status")` matches two elements at
        line 115.
- [ ] **Offline browser test failing on `main` in Chromium and Firefox**
      (found 2026-12-21 at `7eb0bb4`; reproduced on unmodified `main`)
  - [ ] `offline-reader.spec.ts:5`: "the prepared reader opens for the first
        time offline and keeps its place". The restored scroll offset is
        about 106px, not under 30px, at line 70.

## Technical Debt

<!-- Refactoring, dependency updates, and maintenance. -->

## Ideas / Backlog

<!-- Potential features that have not yet been approved. -->

## In Progress

<!-- Tasks currently being implemented. -->

## Completed

<!-- Move completed tasks here for historical reference. -->
