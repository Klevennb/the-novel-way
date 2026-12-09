# Store pictures as immutable local assets referenced by picture blocks

Accepted for ticket 13. Book schema 7 admits the existing canonical `picture`
and `placeholder` blocks on the production writing surface and adds a
`{ kind: "picture", blockId }` note anchor. Database version 4 adds an
additive `assets` store. Backup format 2 carries picture bytes.

**Assets are immutable and committed before the manuscript refers to them.**
An upload is validated (JPEG, PNG or WebP by signature, at most 20 MiB, 16,384
px per side and 40 megapixels), decoded locally and given a display derivative
(longest edge at most 1,600 px; JPEG for opaque or JPEG sources, PNG
otherwise). The original bytes, derivative and their SHA-256 hashes are stored
under a fresh UUID in their own transaction. Only after that commit does the
editor insert or replace the block, so an interrupted upload or quota failure
leaves the manuscript untouched and at worst an unreferenced asset. Every
manuscript save checks, inside its transaction, that newly referenced assets
exist. A stored asset is never overwritten; a colliding ID with different
content is refused.

**Assets are never deleted in this ticket.** Live chapters, trash, pinned
recovery copies and staged restores may all refer to the same asset, so
protection is achieved by not reclaiming at all. Safe reclamation of
unreferenced assets is ticket 26. The cost is storage growth when authors
replace pictures repeatedly.

**Occurrence data lives on the block.** Alt text or an explicit decorative
flag, caption and width (`small`, `medium`, `full`) belong to the picture
block, not the asset, so one file can be described differently in two places.
Saving refuses a picture with blank alt text that is not decorative.
Captions are manuscript words; placeholders are editor-only, excluded from
the manuscript projection and word counts. Display keeps the derivative's
intrinsic dimensions so the aspect ratio holds at every width.

**Picture identity is the block ID.** Move, replace and filling a placeholder
keep the block ID, so attached notes follow. A picture anchor names only the
block ID, so it needs no position mapping: it stays attached while a block
with that ID exists in the chapter. Removing a picture detaches its notes (`previous` keeps the picture
anchor) without deleting them; undo restores both, through the same stamped
anchor attribute as ADR 0011. Notes attach to pictures only, never to
placeholders.

**Controls are keyboard-first.** A Pictures panel beside the editor lists the
chapter's pictures and placeholders, edits the selected one's fields
(committed on `change`), and offers Move up/down, Replace and Remove. In the
editor, Alt+Up/Down moves the selected picture. Pending field edits count as
unsafe work: they block chapter switches and are written into recovery
downloads as `unprocessedPicture`.

**Backups carry bytes.** Format 2 adds `assets/<id>/original` and
`assets/<id>/display` (stored uncompressed) and a manifest `assets` list of
validated metadata. Decoding re-hashes and re-inspects every asset and
requires the carried set to equal the set referenced by the active book and
every recovery copy. Staging verifies and adds assets before activation and
re-checks they exist. Format 1 packages remain importable. Limits rise to 256
MiB compressed, 384 MiB expanded and 4,096 entries because packages are built
in memory.

**Not chosen:** storing image bytes inside the book JSON (makes every save
and recovery copy rewrite megabytes); reference counting (a second source of
truth that can drift from trash, history and staging); content-addressed IDs
(identical files would share a description-free record, but deduplication is
not needed yet and UUIDs keep collision handling trivial). No dependency is
added; decoding uses `createImageBitmap` and canvas.
