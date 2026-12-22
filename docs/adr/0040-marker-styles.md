# Label markers from their position in the book's chosen style

Accepted December 22, 2026 for citation ticket 04.

Each book chooses how its footnotes and citation references are labeled:
numbered superscripts (the default) or the symbols \*, †, ‡ and §. After §
the symbols double (\*\*, ††, ‡‡, §§), then triple, and so on. Every label
is therefore distinct, and a fifth marker is never mistaken for the first.

Labels are never stored. A marker's label comes from its position: the
chapter's footnotes and citation references are numbered together from 1
in reading order, and the pure `markerLabel(number, style)` turns that
number into a label. Labels therefore follow every insertion, removal,
move, undo and redo with no stored state to fall out of step, and each
chapter restarts at 1 or \*. Switching styles changes labels only. The
markers, their targets, the prose, note attachments and word counts stay
as they are.

The style is a book setting, not a writing preference. It describes the
manuscript, and the reader and PDF (tickets 05 and 06) will label markers
the same way, so it belongs with the book rather than with the editor's
display settings.

Book schema 15 adds `markerStyle: "symbols"`, with an optional cover and
citations. As with covers and citations, each book uses the oldest schema
that can hold it. A book using numbers keeps schema 12, 13 or 14, and
switching back to numbers returns it there. Schema 15 stores only
`"symbols"`, because a stored `"numbers"` would be a second way to say the
default. Existing books are not rewritten and open with numbers. Backups
and transfers carry the setting in the book. Their manifests accept schema
15, and a transfer declares the active book's schema, so only books using
symbols need a build that knows schema 15. An older build refuses such a
transfer as newer. It keeps a stored schema 15 book read-only with its
recovery copy, as it would any newer book. Restore points keep the whole
book, so restoring one restores its style. Recovering one chapter from a
restore point keeps the book's current style.

In the editor the style lives in the marker plugin's state, outside the
document. Switching dispatches a transaction that changes no content and
is kept out of history, so it adds no undo step and is never saved as
writing. The number decorations are cached per document and style.

Screen readers hear "Footnote 3" or "Citation 3", never the name of a
symbol: symbol names are read inconsistently, and some voices skip them.
In symbol style the visible symbol is hidden from assistive technology,
and dialog headings keep the numbered name with the symbol shown beside
it. Toolbar labels stay numbered.

The switch is a radio group in Book details. It applies at once, like the
cover, and follows the editing guard: a tab without editing control shows
the current style but cannot change it. Choosing the current style queues
nothing.

The switch adds a few lines to `WritingSession` and `EditorSession`, which
were already past 500 lines. Each change is a thin entry point that needs
the class's private editing guard, save queue or editor state. Labeling
and schema rules stay in `marker-labels.ts`, `footnote-view.ts` and
`writing-book.ts`.
