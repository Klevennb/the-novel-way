# The writing page opens on the chapter, at the author's last place

Accepted December 30, 2026 after the writing page critique.

The writing page opened on a large "THE NOVEL WAY" kicker, the page title,
a row of plain links and the book details form. The chapter selector sat in
that form, far from the text it controls. A book reopened on its last
edited chapter (bookshelf ticket 05), but always at the top, with no focus
anywhere, so an author mid-chapter had to scroll back down and click before
typing.

## The chapter comes first

The page is now in this reading and focus order: a skip link, a compact
header, the save bar, the chapter, then the book's details, structure and
planning tools (`writing-page-markup.ts`). [ADR 0058](0058-wide-screens-widen-the-side-column.md)
moves chapter organization beside the chapter, after its notes.

- The header is one row: the Bookshelf link, the book title, and page links
  styled as outline buttons. The kicker is gone; the craft floor bans an
  eyebrow above a heading.
- The chapter's title is a heading (`#chapter-heading`) with the chapter
  switcher on the same row (`chapter-switcher-view.ts`). The switcher keeps
  its label, "Current chapter", so it is found the same way as before.
- "Skip to chapter text" appears when a keyboard reaches it and moves focus
  into the text.
- The text takes focus when the page opens and after a chapter switch.

## The page returns to the author's place

`WritingPlace` records the open chapter, the page's scroll position, and a
cursor for each chapter the author has visited (`writing-place.ts`). The
page saves it when the author switches chapters, when the tab is hidden,
and when the page closes.

The book still opens on its last edited chapter: where the author last
wrote matters more than a chapter they only looked at. The place then puts
that chapter's cursor back. If it was also the chapter left open, the page
restores the scroll position after the editor takes focus; otherwise it
scrolls to the cursor.

The place is browser UI state, like the beta reader's place
([ADR 0047](0047-personal-links.md)), not part of the book:

- It lives in `localStorage` under `the-novel-way:writing-place:<bookId>`
  (`platform/browser/writing-place-store.ts`). Local storage is synchronous,
  so a save during `pagehide` completes; IndexedDB writes there may not.
- It is per device. Backups, transfers and restore points neither carry nor
  restore it, and no book schema changes.
- It is validated on load. A missing, damaged or unknown place is ignored
  and the chapter opens at its start, as before. The cursor of a chapter
  that no longer exists is forgotten on the next save.
- A cursor is clamped to the chapter's current length, since another tab or
  a restore may have shortened it.
- At most 50 chapter cursors are kept per book, dropping the least recently
  visited.
- A failed read or write is logged as a warning and never blocks writing.

The page owns scroll restoration: it sets `history.scrollRestoration` to
`manual`, so the browser's own restoration cannot compete with it after a
reload. The page also hides its loading-time Bookshelf link before the view
restores the scroll; removing it afterwards shifted the view by its height.

## Consequences

- Reloading, or reopening a book from the Bookshelf, returns the author to
  where they last wrote on this device. Another device opens where that device
  last was.
- Clearing site data forgets places but never touches the book.
- Restoring a place never selects a chapter or changes the book, so it
  works the same in read-only tabs.
