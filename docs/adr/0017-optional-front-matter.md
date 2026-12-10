# Store front matter with the print layout and settle the contents by measurement

Accepted December 10, 2026 for ticket 18. Database version 6, backup format
4, JSON transfer format 3, book schema 8, document version 1 and word-count
version 1 are unchanged. The print renderer version (part of every print key)
moves from 1 to 2. This builds on
[ADR 0016](0016-print-layout-and-pdf-artifacts.md).

**The choice is a print setting.** The print layout gains
`frontMatter: { titlePage: boolean, contents: boolean }`, stored in the
existing `print` row. Each flag is chosen on its own under "Front matter" on
the print page, and the default is neither. Changing either is a layout
change: it is saved apart from the book, changes the print key (so the
current PDF is withdrawn and a new one made), and never makes a book
revision or touches manuscript text. "Use the recommended layout" resets the
page's look and keeps the front-matter choice, which is a separate decision.

The flag is optional on read: a layout stored, backed up or transferred
before this ticket reads as printing no front matter, which is exactly what
it printed. So no store, backup or transfer format changed. An app from
ticket 17 rejects a layout that has the new field (its schema is strict) and
so refuses such a backup or transfer with an error rather than dropping
data. No release separates those two builds.

The flags moved from a separate `PrintInput.frontMatter` into the layout, so
the renderer reads one source and the key covers them once.

**Front matter is generated, never stored text.** The title page holds the
book title (or "Untitled book"). The contents lists every printed chapter's
title, linked to the chapter's named destination, with its first page. Both
come from the same print projection as the chapters, so private material
cannot reach them.

**Numbering is one physical sequence.** Pages are numbered from 1 at the
first page of the PDF, front matter included. The title page counts as page
1 but shows no numeral; every other page, contents pages included, shows its
own index. There is no Roman-numeral front-matter scheme: the numbers the
contents prints, the PDF viewer's page numbers, the page-range table and
later page counts are the same numbers. Chapters still start on a fresh page
directly after the front matter, with no blank page added to force a
right-hand start.

**Page numbers have reserved space.** Each contents entry is a row: the
title wraps in a flexible column, and the number sits right-aligned in a
column 3.5 em wide (five digits of Noto). Because the column's width never
depends on the number, the digits printed cannot change where titles wrap or
how many contents pages there are. Long titles wrap within their column and
long contents continue onto further pages.

**Convergence is measured, bounded and checked.** `settlePages` lays out the
book, reads each chapter's first page from the PDF's own destinations, and
lays out again with those numbers until the numbers printed are the numbers
measured. With reserved space this takes two passes (the first prints no
numbers). The budget stays at three. If it runs out, generation stops with
`ContentsNotSettledError`: "The contents page numbers still changed after 3
layout passes, so no PDF was made. Try again, or turn off “Contents” under
Front matter to make the PDF without it." The status line shows it and
nothing is published. Without contents nothing printed depends on page
numbers and one pass suffices. A settled PDF is then checked by
`checkFrontMatter`: no front matter when none was chosen, exactly one page
for the title page alone, and at least one contents page after the title
page when contents were chosen. Ranges already require that front matter
plus every chapter's pages equals the PDF total.

The rule lives in a pure module (`print-passes.ts`), so convergence and its
failure are unit-tested with scripted layouts. The browser tests check the
same properties on real PDFs, including non-convergence with a one-pass
budget (`GenerateOptions.maxPasses`, used only by tests).

Consequences: the artifact's `frontMatterPages` now varies with the choice,
and the page-range table shows a "Front matter" row when there is any. The
renderer was split into styles (`print-styles.ts`), text helpers
(`render-text.tsx`) and front matter (`render-front-matter.tsx`) to keep
each file focused. Contents numbers align with the first line of a wrapped
title. The PDF remains untagged.
