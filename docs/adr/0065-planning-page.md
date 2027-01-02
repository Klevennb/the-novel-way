# Planning gets its own page in the writing workspace

Accepted January 1, 2027 for writing-page ticket 14 (critique F37).
The maintainer confirmed the split: planning gets its own page for the book,
linked from the writing header.

The idea board and mind maps sat below the manuscript as two collapsed
disclosures. Opened, the empty board alone was about 2,100px tall, most of
it empty Connections and Board trash panels. Planning is a different kind of
session from drafting, and it pushed the book's details and backups far
down the page.

## Decision

- **Planning is a page inside the writing workspace, not a new HTML route.**
  A **Planning** button in the writing header, beside **Citations and
  references**, shows it in place of the writing page
  (`book/planning-page.ts`). As with Citations
  ([ADR 0037](0037-book-citations.md)), the writing page is hidden, not
  removed. The editor, its pending text and its undo history survive the
  visit. Planning shares the one session, editing control, autosave, save
  bar, leave-page guard and recovery download. A separate `planning.html`
  would have needed a second editing lock, a second autosave and a
  navigation guard between the two pages: a second copy of the riskiest
  code in the app, for no gain to the author.
- **It has its own address.** Opening Planning sets the fragment
  `#planning` with `history.replaceState`, and closing it clears it. A
  reload, or reopening offline, returns to Planning. Because it is still
  `writing.html`, it needs no new build input or offline manifest entry:
  the cached writing page already serves it.
- **One page at a time.** Opening Planning closes Citations, and opening
  Citations closes Planning. **Back to writing** returns focus to the
  Planning button. Focus mode is offered only from the writing page.
- **The tools are headed sections, not disclosures.** On their own page
  they open by default under level 2 headings ("Idea board", "Mind maps").
  Opening Planning focuses "Idea board". The page is a region named
  "Planning". Their panels keep their level 3 headings. They are parts of
  each tool's card, split by hairline rules, never nested cards.
- **Connections and trash show only with content.** Connections appear once
  the board has two cards or a connection exists, or while a connection
  label is being typed. **Change a connection** appears only when there is
  a connection to change. **Board trash** and **Map trash** appear only
  while they hold something.
- **Nothing about the data changed.** Copy to idea board, chapter links,
  backups, transfers and recovery copies are unchanged; the book schema is
  the same.

## Consequences

- The writing page ends with the book's details after the chapter. The
  `.book-planning` wrapper is now `.book-settings`.
- The Back button does not close Planning, since opening it adds no history
  entry, matching Citations.
- Browser tests open the page with `openPlanning` and leave it with
  `backToWriting`. `planning-page.spec.ts` covers reaching the page, its
  address, the swap with Citations, content-only connections and trash, and
  copy to board. `offline-planning.spec.ts` reopens Planning from its
  address with the server stopped.
