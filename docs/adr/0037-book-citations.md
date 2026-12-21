# Keep citations with the book on an in-workspace page

Accepted December 21, 2026 for citation ticket 01.

A citation is a reusable source record owned by one book: a stable ID, a
kind (website, book, article or other), a required title, optional creators,
publication, date, web address and free-text details. The pure model,
validation and add, edit, remove and restore commands live in the citations
feature. The book feature only attaches the collection to its snapshot.

Book schema 14 adds a non-empty `citations` array, with an optional cover.
Each book uses the oldest schema that can hold it: 12 without a cover or
citations, 13 with only a cover, 14 with any citation. Removing the last
citation returns the book to 13 or 12. Existing books are not rewritten,
so no storage upgrade is needed and they open with an empty collection.
Citations stay out of chapters, counts, activity, reader and print output.
Field order is fixed (the ID first and `schemaVersion` in place) because
transfer duplicate detection compares serialized snapshots.

Changes use the existing fenced save queue and editing guard. A refused or
unchanged command queues nothing. A failed save keeps the change pending for
retry, and unprocessed form drafts join the existing recovery download.

The page is a view inside the writing workspace rather than a separate HTML
route. The editor stays mounted and hidden, so pending writing, undo history,
editing control and autosave are shared without a navigation guard. Delete
offers undo instead of a confirmation dialog, matching note removal.
Deleting a citation that later tickets let chapters reference will need a
reference check before removal.

Backup and transfer formats are unchanged. Their manifests now accept schema
14; transfers declare schema 14. An older build refuses such a file, but
when only a retained copy has citations it may report the file as invalid
rather than as newer. No data is lost either way, so a new format version
is not justified.

The citation command keeps WritingSession above 500 lines, as the cover
command did. It needs the same private editing guard and revision queue.
Transformation and validation stay in `citation-change.ts` and the
citations feature.
