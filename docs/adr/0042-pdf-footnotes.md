# Print footnotes and cited sources at the foot of each marker's page

Accepted December 22, 2026 for citation ticket 06.

The PDF, and therefore fixed pages, now prints each footnote marker and
citation reference where the author placed it, labeled exactly as in the
editor and reader. Each occurrence's entry (the footnote text, or the cited
source's details) prints at the foot of the page that holds its marker,
below a short rule. The marker links to its entry and the entry's label
links back to that exact occurrence, so a source cited twice has two
entries and two return links. Download and fixed pages keep sharing one
artifact.

## What enters the print input

`printManuscript` gives each chapter a `notes` list built by
`ChapterNotes`: one entry per marker in reading order, with the label from
the manuscript feature's `markerLabel` in the book's marker style. Footnote
text becomes one paragraph per non-blank line. A citation becomes one
paragraph: italic title, then creators, publication, date and details as
sentences, then the web address. Only cited sources enter, and only from
chapters that print, so private notes, unused citations and trashed
chapters stay out. The chapter schema checks that marker ids in reading
order equal the note ids.

Because the notes are part of the print input, the print key changes when
a footnote, cited detail, marker or marker style changes. Earlier PDFs then
become stale through the existing key comparison. `PRINT_RENDERER_VERSION`
is now 4, so every PDF made before this change is stale too.

A reference whose source is no longer among the book's citations stops
generation with `MissingCitationError`. The print page shows the chapter
title and how to recover: choose a source for the reference, remove it, or
restore the citation from a restore point. No partial PDF is offered as
current.

## Layout

React-PDF's fixed footers cannot reserve space per page, and footnotes have
to. Chapter pages therefore use React-PDF's new pagination engine: a page
template whose content outside the flowing children is laid out on every
page with its space subtracted from the text area. The template holds the
page number and that page's footnote block. Front-matter pages use the same
template without notes.

The template cannot measure the text it shares a page with, so placement
uses passes, like the contents page in
[ADR 0017](0017-optional-front-matter.md):

1. Entry text breaks into lines in the worker, measured with fontkit at
   entry size. Each line renders as its own text node, so a plan can split
   an entry between pages at an exact line.
2. After each render, PDF.js reads back every marker's link annotation:
   page within its chapter and position on the page.
3. `planNotes` assigns entries to the pages their markers landed on and
   fills each foot. It keeps room for every later entry's first line and,
   when an entry does not fit, ends the segment with "(continued on the next
   page)" and starts the remainder with "(continued)". Feet take at most
   half the text height.
4. When even one entry line cannot fit below a marker, or the entry pushed
   its own marker onward before, the plan holds the page foot so the
   marker's line moves to the next page. Entries continuing past a
   chapter's last text add pages to that chapter.
5. The PDF is accepted when a pass reproduces the plan it was made with and
   the contents page numbers agree.

Plans are keyed by chapter and page within the chapter, so chapters settle
independently. A book without markers needs the same passes as before. With
markers the budget is eight passes (`MAX_NOTE_PASSES`); the test fixtures
settle in about five. If the plan still moves after eight,
`NotesNotSettledError` asks the writer to change text size, line spacing or
page size. No PDF is offered in that case.

React-PDF records a named destination at the node's own box without its
parent's offset. Entries are therefore direct children of the page, and the
return destination for each marker is a 1×1 anchor placed at the marker's
measured position.

## Symbols

The bundled Noto subsets lack † and ‡. Marker labels use Liberation Sans
Regular from `pdfjs-dist`, which is already bundled for offline PDF reading,
so no new dependency is needed. The font is GPLv2 with a font-embedding
exception, so embedding it in a PDF does not place the document under the
GPL. Prose and entries still use Noto. The print font version includes the
Liberation Sans package version.

## Consequences

- The PDF and fixed pages show footnotes and citations, and the contents
  page, chapter ranges and estimated page counts come from that same
  PDF.
- Books with markers take a few more render passes. Books without markers
  take no extra passes.
- Unusual layouts, very tight pages with many long entries, can fail to
  settle. They report an error and suggest layout changes rather than
  printing a wrong PDF.
- `note-plan.ts` is about 340 lines, above the 300-line guideline. Planning
  for a page and holding a marker over depend on each other closely, and
  splitting them would scatter one algorithm.
- PDFs remain untagged; markers are links but are not tagged as footnote
  references.
