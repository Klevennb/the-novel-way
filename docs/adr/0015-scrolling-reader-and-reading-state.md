# Read scrolling chapters with reading state kept outside the book

Accepted December 9, 2026 for ticket 16. Database version 5 adds a `reading`
store. Backup format 3 and JSON transfer format 2 are new. Book schema 8,
document version 1 and word-count version 1 are unchanged.

**The reader is its own page and never writes the book.** `/reader.html`
loads the active book through `BrowserWritingRepository.load()` and
validates it with `openWritingBook`. It never claims editing control or
saves the book, so it works in any number of tabs beside the writing tab.
It follows other tabs' changes through the existing change notifications
and polling. A reload is skipped unless the reader-facing content changed.

**Reader content is a whitelist of a whitelist.** `readerBook` starts from
the book feature's `manuscriptProjection`, which already omits placeholders
and everything except chapter IDs, titles and documents. It then copies only
reader-facing block fields:

- runs and heading levels;
- scene breaks;
- a stored picture's asset ID, caption, width and alt text (empty when
  decorative).

Notes, excerpts and context, starting guidance (stored as notes), statuses,
targets, act groups, goals, author name, activity and writing preferences
cannot reach the renderer. All text is set as DOM text, never parsed as
markup. A picture omitted by a book transfer becomes caption-only content,
or nothing when it has no caption. Its file name and alt text are not shown.

**Missing and damaged pictures are reported, not hidden.** A stored picture
whose asset is absent, whose record fails validation or whose bytes fail to
decode shows an actionable message in its place. A chapter-level alert
counts them. The reader never shows a blank box as if the picture were
fine.

**Positions are semantic.** A position is
`{ chapterId, chapterIndex, blockId, blockIndex, offset }`. `offset` is a
UTF-16 offset into the block's reading text: for a text block, its runs
joined; for a caption, the caption. Screen coordinates are used only to find
the first block and character below the reading bar, by binary search over
character boxes, and are never stored. `resolvePosition` matches by identity
first, wherever the chapter or block now is. Otherwise it uses the stored
ordinals to choose the nearest surviving block, then the nearest surviving
chapter. Offsets are clamped to the current text. The reader restores a
position after pictures are sized, so layout shifts do not move it. It
records the place again after scrolling, and before replacing content
changed by another tab.

**Reading state is outside the book.** We considered storing reading settings
and position in the book (schema 9), like writing preferences. Every scroll
would then be a book revision, needing editing control and conflicting with
the writing tab's fenced saves, and a read-only tab could not remember its
place. Instead, database version 5 adds `reading: { id: bookId, payload }`
with `payload` = `{ preferences, position }`. It is keyed by book ID, so a
replaced book does not inherit another book's place. Restoring the same book
finds its own. Writes are single-row puts in their own transaction and never
touch `books`, `control` or revisions. Concurrent reader tabs follow
last-write-wins, which is acceptable for a place and settings. The upgrade
is additive and rewrites no existing data.

Reading preferences are `font` (serif/sans/mono), `size` 14–32 px,
`lineHeight` 1.2–2.4, `measure` 20–48 em and `paragraphSpacing` 0–2 em.
Defaults are serif/20/1.6/36/1. Size is stored as pixels at the browser's
default text size and applied in `rem`, so browser text scaling still
works. Stored state is validated on load. Unreadable state falls back to
defaults with a notice and is replaced by the next write. It is never
silently treated as valid.

**Saving is prompt because unloads are not reliable.** Position changes are
coalesced for 250 ms after scrolling settles. A settings change is written
at once. The in-app "Write" link waits for the write before navigating.
`pagehide` and `visibilitychange` start a best-effort write. Browsers may
abandon a write started while a page unloads, so the most recent fraction of
a second of scrolling can be lost when a tab is closed. A failed write
leaves the state in memory, shows a non-blocking notice and is retried by
the next change.

**Backups and transfers carry reading state for the active book.**
`BackupSnapshot` gains optional `reading`, read in the same transaction as
the book. Unreadable stored state is left out. Activation writes it for the
incoming book ID, and a package without reading state leaves what the
destination remembers.

- **Full backups:** a package with reading state is format 3 and adds a
  hashed `reading.json`. Without one it is still written as format 2, so
  older apps can restore it. We first considered adding the entry to format
  2, but older archive readers refuse unknown paths, so that would have made
  new backups unrestorable by them with a misleading error. Format 3 must
  contain `reading.json`, and formats 1–2 must not.
- **JSON transfers:** format 2 adds optional `reading`. Format 1 is still
  accepted, but may not carry `reading`. Older apps report a format 2
  transfer as made by a newer version.

Invalid reading state makes a package or transfer invalid, as any other
inconsistent content does.

**Typography is independent.** Reader settings set CSS custom properties on
the reader page only. Writing preferences remain in the book and style only
the editor. Print layout is separate (ticket 17). No setting changes
manuscript content.

**Layout.** At widths under 64 rem, contents open in a modal drawer: focus
moves to the current chapter, Escape or Close returns focus to the opener,
and choosing a chapter focuses its heading. Wider screens show contents
beside the chapter. Controls meet a 44 px target. Long titles and words
wrap, without horizontal overflow at 360, 390, 768, 1024 and 1440 px or at
200% text size. Chapter navigation shows title-only chapters, marked "no
text yet". An empty manuscript, no book and an unreadable book each explain
what to do next.

Consequences: an older app that opens database version 5 fails to open it
until updated, as with version 4. Reading state for books that were
replaced stays as small orphan rows. Ticket 26's cleanup may reclaim them.
Fixed-page reading (ticket 19) can reuse the position model, adding its own
artifact key and page index.
