# Prepare and preview a beta reading round locally

Accepted December 26, 2026 for beta reading ticket 02.

An author can name a beta reading round, choose its chapters and see exactly
what readers would receive, before sharing exists in this browser. The
workflow is one page, `/beta-reading.html`, opened from **Share with beta
readers** in the Reader view and from **Beta Reading** in the book's
navigation. Both links carry the selected library entry, like every other
book view ([ADR 0029](0029-entry-bound-book-views.md)). Cancelling returns
to the view that opened the workflow, for the same entry.

## What a selection is

A round offers either the whole manuscript or an explicit set of chapter
identities. These are the two cases of one discriminated union.

- A whole-manuscript round follows the book. Chapters added later are
  included, as the [design](../design/beta-reading.md#starting-a-round)
  requires.
- An explicit choice stores chapter IDs only, never positions. Single
  chapters, ranges and combinations all add IDs to one set, so a chapter
  is never chosen twice. A range is resolved when the author adds it.
  Inserting a chapter between two chosen ones therefore leaves it
  unchosen, and reordering shows the same chapters in the new manuscript
  order.
- A chosen chapter that leaves the manuscript is not shared, and the page
  says how many were left out. Its ID stays in the choice, so restoring it
  from the trash chooses it again.

## What the prepared copy contains

`prepareRound` builds the copy from the reader projection (`readerBook`)
alone. That projection already omits notes, placeholders, guidance,
statuses, groups, goals, activity and uncited sources
([ADR 0015](0015-scrolling-reader-and-reading-state.md),
[ADR 0041](0041-reader-markers.md)). The copy then keeps only the selected
chapters. It lists each stored picture those chapters show once, so a
picture shared with an unselected chapter is included, and one used only
by unselected or trashed chapters is not. Omitted pictures follow the
reader rule and become captions. Word counts use the shared manuscript
counter, so they match writing progress.

Reusing the reader projection, rather than writing a second filter, means
the reader and beta readers cannot disagree about what is reader-facing.
The preview renders chapters with the reader's own `renderChapter`. The
shared content styles moved into `src/app/reader-content.css`. Footnotes
and cited sources are listed under each previewed chapter, and their
markers move focus to the entry.

The page checks every picture file in the selection, not just those in the
chapter on screen. It reports missing or damaged files, because readers
could not receive them.

## Nothing leaves or changes

The draft (its name and selection) is ordinary page state. It is not
stored, and cancelling or leaving discards it. The page loads the book
through `openBookPage` and never claims editing control or writes to
storage. Nothing is uploaded, and the page says so. When the book changes
in another tab, the change notification and polling reload it. The
choices survive because they refer to identities. Private feedback and
disabled PDFs are shown as the round's defaults (`ROUND_DEFAULTS`). The
controls to change them belong to later tickets.

No schema, backup or transfer format changes. The new route is part of the
production build, so the offline worker caches it with the other views.

## Consequences

- Ticket 04 can publish the prepared copy as is. Sharing then needs an
  activated browser (ticket 03).
- Keeping drafts unsaved avoids a storage change now. A draft is lost on
  reload. If authors need drafts to survive that, they will need their own
  record outside the book snapshot.
- `selectRound` narrows a projection built once per load. Changing the
  selection does not re-project the whole book.
