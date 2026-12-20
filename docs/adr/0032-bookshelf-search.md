# Search the bookshelf from loaded summaries

Accepted December 19, 2026 for bookshelf ticket 06.

The header search filters the shelf's validated catalog summaries in memory.
A keystroke never opens storage, reads a manuscript or decodes a picture, and
searching never claims editing control or writes. The library adapter stays
the only reader of IndexedDB and keeps its existing recency order; filtering
only removes cards, so matches keep that order and **Start New Novel** stays
first.

Matching is a substring test on the displayed title (including the
"Untitled novel" fallback) and the author. Both sides are folded with NFKC,
locale-independent lower case and collapsed whitespace, so results do not
depend on the browser's locale. Accents remain significant: folding them
would need a locale-aware collation that can surprise authors writing in
other languages. Unavailable entries have no readable title or author, so
they appear only when the query is empty.

The shelf reuses the writing change channel. Committed saves, creations and
openings publish a notification; focus, visibility and the existing two-second
poll cover missed messages. A refresh that finds identical summaries leaves the
DOM untouched, and a changed shelf re-renders with the focused control restored,
so polling does not disturb keyboard users. A failed refresh keeps the last
loaded cards searchable and shows an alert until a later refresh succeeds.

Result counts go to a separate polite status region after typing settles for
400 ms. The grid itself is no longer a live region, which previously would have
re-read every card on each keystroke.
