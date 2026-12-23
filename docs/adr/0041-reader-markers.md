# Open footnotes and cited sources in the reader, then return

Accepted December 22, 2026 for citation ticket 05.

The scrolling reader now shows footnote markers and citation references
where the author placed them. They are numbered and labeled exactly as in
the editor: one sequence per chapter, in the book's marker style. Opening
a marker shows its footnote text, or its cited source's details, in a
modal dialog. **Back to the text**, Escape or closing the dialog returns
focus to the marker that opened it, at the same scroll position.

The reader projection decides what a reader may see. Each marker carries
its number, its label and either its footnote text or a copy of the cited
source's reader-facing fields: kind, title, creators, publication, date,
web address and details. Sources no chapter cites never enter the
projection, nor do private notes, which were already excluded. A reference
whose source is gone carries no details, and opening it says that the
source is missing. Labels are computed in the projection, with the same
`markerLabel` the editor uses, so the two cannot disagree.

Markers are not reading text. Reading offsets, stored reading positions
and the text measured to find the place on screen all skip marker labels.
Positions saved before this change therefore still resolve to the same
passage. A marker's label is a control's name, not prose.

Each occurrence has its own identity, so a source cited twice returns to
the occurrence that was opened. While a marker is open the remembered
reading place does not change: inspecting a reference never moves it.
Returning restores the previous scroll position. If the window was resized
in the meantime, the text realigns to the reading place instead, because
the old scroll offset no longer points at the same text.

The reader reloads when another tab saves the book. If the open marker
still exists, the dialog shows its newer content. If it is gone, the
dialog closes and a status message explains that the marker was removed
and that the reader is back at the reading place. Focus moves to the
chapter heading. No other reference opens in its place, even one with the
same number.

The dialog only reads saved content. It never edits the book, and it
never fetches a web address; the address is a link the reader can follow
when online. Long footnotes, titles and web addresses wrap within the
dialog on narrow screens.

Screen readers hear "Footnote 2" or "Citation 3" for each marker, and the
dialog heading has the same name. In symbol style the symbol is shown
beside the number but hidden from assistive technology, as in the editor.

The marker dialog and its navigation live in their own modules, so the
scrolling reader view only routes clicks, refreshes and scroll restoration.
Fixed pages and PDF output still leave markers out; ticket 06 renders them.
