# Generate print layouts as keyed, immutable PDF artifacts

Accepted December 10, 2026 for ticket 17. Database version 6 adds a `print`
store. Backup format 4 and JSON transfer format 3 are new. Book schema 8,
document version 1 and word-count version 1 are unchanged. The renderer
strategy (React-PDF in a worker, PDF.js for inspection) is the one validated
in [ADR 0002](0002-shared-pdf-artifact.md).

**Printing is its own page and never writes the book.** `/print.html`, linked
from the writing page as "Print and PDF", loads the active book read-only
through `openWritingBook`, as the reader does. It never claims editing
control. It follows other tabs' saves through the existing change
notifications and polling. A refresh is skipped unless the book ID, saved
revision or layout changed. The PDF code (React-PDF, fonts, PDF.js) is
bundled only into that page. The writing and reader pages load none of it.
The print feature exposes a light `content` entry (layout schema, store
contract) that recovery and the platform adapters import without pulling in
the renderer.

**The renderer input is a whitelist.** `printManuscript` starts from the book
feature's `manuscriptProjection` and copies only the book title, chapter IDs
and titles, and reader-facing blocks: paragraphs and quotations (text runs),
headings, scene breaks, stored pictures (asset ID, caption, width) and
captions of omitted pictures. Placeholders are already gone. Notes,
excerpts, guidance, statuses, targets, groups, goals, author name, activity,
alt text and file names never reach the worker. `buildPrintInput` adds the
layout, front-matter flags and exactly the pictures the manuscript uses, and
the whole input is validated with a strict schema on both sides of the
worker boundary. A blank book or chapter title prints as "Untitled book" or
"Untitled chapter N". PDF metadata is limited to the title, a fixed creator
and producer ("The Novel Way") and a fixed epoch date, so the bytes do not
reveal when or where they were made.

**An artifact is keyed by every input.** `printKey` is the SHA-256 of a
canonical JSON document holding the renderer version, font package versions,
layout, front-matter flags, manuscript and each picture's ID, media type,
dimensions and SHA-256. Picture bytes are checked against that hash in the
worker before rendering, so the key covers them without hashing megabytes
on every refresh. A `PrintArtifact` holds the key, the exact PDF bytes, the
page total, the front-matter page count and each chapter's start and end
page. Ranges come from named destinations: each chapter title carries its
chapter ID, and PDF.js resolves the destinations of the finished bytes. The
renderer makes up to three passes until the contents page numbers it printed
agree with those destinations.

**One service decides what is current.** `PrintService` owns generation for
the page:

- A request with a new key waits 1,000 ms (coalescing). Further requests in
  that time replace it. A request while generating aborts the running
  generation (supersession), which terminates its worker.
- A finished artifact is published only if its key is still the wanted key
  and equals the key computed in the worker. A stale result can never become
  current.
- Stages (laying out, checking), failure with the actionable message,
  cancel and retry are reported in one snapshot that the view renders.
- When the book changes, the last artifact becomes `previous`, labeled with
  the saved revision it was made from. The page offers it only as
  "Download earlier PDF (saved revision N)". "Download PDF" is enabled only
  for an artifact whose key matches the current book and layout, so stale
  text is never exported silently.
- Artifacts are kept in memory only, for the current and previous key.
  Storing them would add hundreds of megabytes of derived data to quotas and
  backups. Generation of a typical novel takes seconds and is repeated when
  the page is opened.

**The layout is print-only and stored outside the book.** Database version 6
adds `print: { id: bookId, payload }`, written in its own transaction like
reading state, so changing the layout never makes a book revision. Fields
and bounds:

| Field                                | Values                                      | Default    |
| ------------------------------------ | ------------------------------------------- | ---------- |
| `trim`                               | 5×8, 5.25×8, 5.5×8.5, 6×9 in, A5, US Letter | 6×9 in     |
| `font`                               | Noto Serif or Noto Sans                     | Noto Serif |
| `fontSize`                           | 9–14 pt                                     | 11 pt      |
| `lineHeight`                         | 1–2                                         | 1.35       |
| `marginVertical`, `marginHorizontal` | 0.5–1.5 in                                  | 0.75 in    |
| `indent`                             | 0–3 em                                      | 1.5 em     |
| `paragraphSpacing`                   | 0–2 em                                      | 0          |
| `pictureWidths.small`, `.medium`     | 20–100% of text width, small ≤ medium       | 35%, 65%   |

Full-width pictures use the whole text width. The defaults follow the plan's
recommended 6×9 layout. One adjustment from the phase-0 fixture is recorded:
that fixture separated paragraphs with 0.8 em of space and no indent, which
suits screens. Book convention, and the plan, is a first-line indent with no
space between paragraphs, so the defaults are indent 1.5 em and spacing 0.
The first paragraph after a heading, scene break, picture or chapter title
is not indented. Chapter titles are set at twice the text size. Page numbers
sit in a 14 pt footer centered in the bottom margin. None of these settings
changes manuscript text. An invalid edit shows an alert and the last valid
layout stays in use. Unreadable stored layout opens as the default with a
notice and is replaced by the next valid save. Concurrent print tabs follow
last-write-wins.

**Every chapter starts a page, without forced blanks.** Each active chapter,
including a title-only chapter, starts on a new page, left or right. No blank
page is inserted to force right-hand starts. Front matter (an optional title
page and contents) is supported by the renderer and counted in the artifact,
but the page does not offer it yet. Ticket 18 adds those settings; see
[ADR 0017](0017-optional-front-matter.md).

**Pictures fit and missing ones stop the PDF.** A picture's width is its
size setting's share of the text width. Its height is limited to the text
height less three caption lines, and at most 80% of the text height. It is
scaled proportionally inside both limits, never stretched or clipped. A
picture never splits across pages, and it moves to the next page unless two
caption lines fit below it. Print embeds the stored display copy (already
oriented, at most 1,600 px on its longer edge). That is about 355 dpi across
the default 4.5 in full-width text block, and it keeps the input
small. A picture
omitted by a transfer prints its caption alone. A picture whose file is
missing or damaged (bad hash, signature or decode) stops generation with a
message naming the chapter and how to fix it. Printing a silent gap would be
a stale or wrong export.

**Fonts are bundled and checked.** Noto Serif and Noto Sans WOFF subsets
ship with the print page (`@fontsource/noto-serif` 5.3.0 and
`@fontsource/noto-sans` 5.3.1, pinned, SIL OFL). Each character is routed to
the Latin, Greek or Cyrillic subset that covers it, so those scripts mix in
one paragraph. A character no subset covers stops generation with "The
print fonts cannot draw U+XXXX…", rather than printing an empty box. Font
versions are part of the key.

**Text extraction is for tests only.** Inspecting a PDF's full text and links
costs as much as rendering on large books. The app inspects only
destinations. Tests and the experiments page pass `diagnostics: true` to also
read text, tags and links.

**Backups and transfers carry the layout.** `BackupSnapshot` gains optional
`print`, read in the same transaction as the book. Unreadable stored layout
is left out. Activation writes it for the incoming book ID. A package
without one leaves the destination's layout.

- **Full backups:** a package with a print layout is format 4 and adds a
  hashed `print.json`, and may also hold `reading.json`. Otherwise packages
  are format 3 or 2 as before, so older apps can still restore them. Format 4
  must contain `print.json`, and earlier formats must not.
- **JSON transfers:** format 3 adds optional `print`. Formats 1 and 2 still
  import but may not carry it.

Consequences: an older app that opens database version 6 fails to open it
until updated, as with earlier versions. Print layouts of replaced books stay
as small orphan rows until ticket 26's cleanup. The PDFs are not tagged for
assistive technology; React-PDF does not produce tagged PDFs. Generating a
long book takes seconds to tens of seconds and is repeated after a reload.
Fixed-page reading (ticket 19) can reuse the artifact and its ranges.
