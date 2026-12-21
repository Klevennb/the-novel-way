# Keep the cover with the book and outside its manuscript

Accepted December 20, 2026 for bookshelf ticket 09.

A cover is a book setting. Book schema 13 requires a cover containing either
an immutable asset ID or explicit omitted source metadata. A book without a
cover continues to use schema 12, including after removal. This avoids a
rewrite of existing books and keeps covers out of chapters, counts, activity,
reader and print output. Changes use the existing fenced save queue. The
catalog caches only the display asset ID. Its title remains the fallback.

Reuse the verified original and display files from ADR 0012. All datasets
(including inactive entries), recovery copies and stages protect their cover
through the same reference scan as manuscript pictures. Removing a reference
does not delete a file.

When any active or retained book has a cover, use backup format 6 or transfer
format 5. Backups preserve the exact setting and all referenced bytes.
Transfers retain only the source name, size, type, dimensions and hash, never
a local reference. A previously omitted cover stays omitted until replaced.
Older formats remain readable and cover-free exports retain the previous
format selection. Database, library entry and manuscript versions stay fixed.

The small cover command stays in WritingSession even though that file now
slightly exceeds 500 lines. It must use the same private editing guard and
revision queue as metadata edits. The actual transformation, validation and
image handling stay outside the session.
