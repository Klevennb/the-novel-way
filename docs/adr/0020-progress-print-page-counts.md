# Read progress page counts from the shared print artifact

Accepted December 10, 2026 for ticket 22. Book schema 8, database version 6,
backup format 4 and transfer format 3 are unchanged. Nothing new is stored.

**Counts come only from a PDF.** The progress page composes the same
`PrintService`, `PrintWorkspace` and worker renderer (`generatePdf`) as the
print page and fixed-page reader. Chapter ranges, front-matter pages and the
total come from the published `PrintArtifact`, which reads them from the
PDF's own chapter destinations. There is no words-per-page estimate and no
second pagination engine. `printPageCounts` refuses an artifact whose front
matter plus chapter pages does not equal its total, or with an empty chapter.
Such counts are never displayed.

**The progress side is a pure state.** `printPagesState(snapshot, revision,
readError)` maps the print snapshot to one of four states:

- **calculating:** before the first PDF. It shows "Calculating", not a guess.
- **current:** the PDF matches the current book and layout, and it was made
  from the saved revision whose words progress shows.
- **out-of-date:** last-known counts from an earlier PDF while a new one is
  prepared, or while progress shows words from a newer revision.
- **failed:** an actionable message. Retry appears when asking again can
  help. A book that cannot be printed (a missing picture file, no chapters)
  must change first, so it gets no retry. Any last-known counts stay visible,
  marked out of date.

Comparing the revision stops pages and words from silently describing
different saves. A later revision that prints identically (notes, statuses)
shares the same key, so the service relabels the artifact and counts become
current again without a new PDF.

**Wording follows the plan.** The heading is "Estimated print pages" until
matching output exists. It becomes "Print pages" only for the current state.
Out-of-date figures are labeled in the status line, the total and the table
caption, and are styled muted and italic. Colour is never the only signal.

**Late artifacts cannot change current counts.** `PrintService` already
publishes only results whose key is still wanted. Progress reads only the
service snapshot. Unit tests drive a real service through superseded runs
that finish late, failures, retry and same-key revisions.

**Print stays independent of progress.** Progress imports print types only.
The print feature does not import progress. App composition
(`src/app/progress-pages.ts`) wires the print service and browser stores
behind a narrow `PrintPagesPorts` interface. It is loaded with a dynamic
import. The progress entry chunk stays small, and word counts render before,
and regardless of, the PDF code loading. A failed import shows its own error
in the pages section. Generation runs in a worker. Its failures surface only
in the pages section, and the word report, goals and writing remain usable.

**The layout is re-read on every refresh.** Layout changes on the print page
do not create book revisions or change notifications. The pages refresh
therefore passes `readLayout`, so the existing 2-second poll, focus and
visibility refreshes pick up font, trim, front-matter and picture-width
changes. The first request is immediate. Later ones use the service's
1-second coalescing.

**Access to layout settings is a link.** The progress page links to
`/print.html`. Progress never edits the layout or the book.

Consequences: opening progress generates a PDF in the background, as fixed
pages do. For long books this costs seconds of worker time per change while
the page is open. Artifacts remain in memory only. A reload recalculates,
showing "Calculating" first.
