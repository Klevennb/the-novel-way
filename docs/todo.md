# Project TODO

A running list of planned features, improvements, bugs,
and technical debt.

## Planned Features

- [ ] **Citation & Footnote System**
  - [x] Create a dedicated citations and references page.
  - [x] Support adding, editing, and deleting citations.
  - [ ] Support external URLs, books, articles, and other sources.
  - [x] Allow citations to be referenced from within chapters.
  - [x] Add inline footnote markers (*, †, ‡, §) and
        numbered superscripts (¹, ², ³).
  - [x] Make footnote markers clickable, linking to their
        corresponding citation or footnote.
  - [x] Allow navigation back to the original reference.
  - [x] Automatically manage footnote numbering and ordering.
  - [x] Preserve citations and footnotes when exporting
        the manuscript.

- [ ] **[Beta reading and reader feedback](design/beta-reading.md)**
  - Share selected chapters or a whole manuscript without sign-in pages.
    Collect feedback by version and review it alongside the writing.
  - First verify that the proposed Cloudflare setup can support the
    pilot at $0 per month without paid overages.

## Enhancements

<!-- Improvements to existing functionality. -->

- [ ] **[Writing page critique: open items](reviews/writing-page-critique.md)**
  - The 12 most serious findings are fixed. About 40 remain, grouped as
    saving and recovery, chapters, writing and notes, layout, and polish.
  - Tracked as 17 tickets in
    [.scratch/writing-page-critique](../.scratch/writing-page-critique/spec.md).
    Tickets 02, 05 and 14 need a product decision first.

## Bugs

<!-- Known issues that need to be resolved. -->

## Technical Debt

<!-- Refactoring, dependency updates, and maintenance. -->

## Ideas / Backlog

<!-- Potential features that have not yet been approved. -->

## In Progress

<!-- Tasks currently being implemented. -->

## Completed

<!-- Move completed tasks here for historical reference. -->

### Browser regressions resolved on 2026-12-21

- [x] Keep Bookshelf in the sticky reader bar so the reading line stays
      fixed during scrolling and restoration. Verify chapter and character
      offsets, edits to nearby content, fixed pages, backup and transfer
      recovery, and offline reopening in Chromium and Firefox.
- [x] Exercise the guarded Bookshelf link in the note recovery workspace
      and verify the print keyboard order through Download PDF at 360px
      and 1024px.
- [x] Stabilize replacement, multi-book takeover, passage-note recovery
      and writing navigation tests. Disable live reload on the Playwright
      server, wait for delayed saves at the repository, and inject the
      failed passage edit as one input.
- [x] Preserve the full selected passage when focus moves to a note
      command before the browser sends its final selection change.
- [x] Wait for the editable chapter before testing backup takeover and
      for visible chapter text before measuring the reader sidebar.
