# Wide screens give their room to notes and chapters

Accepted December 31, 2026 for writing-page ticket 10. This amends
[ADR 0054](0054-writing-page-opens-on-the-chapter.md).

The writing page was 56rem wide at every size. At 1440px the text was
499px wide with 288px of empty desk on each side, and the chapter list was
below the book's details, far from the text.

## Decision

- From 76rem the page and the recovery sections under it widen to 72rem.
- The text column keeps the width it has on the 56rem page, two thirds
  after padding and the gap, so the line length is unchanged. Writing
  margins from writing preferences still apply inside it.
- The side column holds the chapter's notes and then Organize chapters,
  from 48rem up. Below 48rem the page is one column, as before.
- Sections spanning the wider page hold paragraphs to 70ch and book
  details fields to 40rem.

Chapter organization moved in the markup, from after book details to
after the notes. Ticket 10 asked to keep keyboard order unchanged, but
placing the chapter list beside the text with CSS alone would send focus
from the notes down to book details and back up to the chapters. Keyboard
order following the visual order matters more (WCAG 2.2, 2.4.3 and
1.3.2). The order is now: skip link, header, save bar, chapter, notes,
chapter organization, book details, idea board, mind maps. The skip link,
the save bar and everything before the chapter are unchanged.

## Consequences

- `tests/browser/wide-layout.spec.ts` checks the columns at 360, 1024 and
  1440px, that the text and its column keep the same width at 1024 and
  1440px, and the order of the regions.
- Organize chapters is still closed when the page opens. Opening it by
  default on wide screens would change what tests and authors find at
  1280px, so it is left to the author.
- Playwright's default 1280px viewport now gets the wide layout, so every
  browser test runs against it.
