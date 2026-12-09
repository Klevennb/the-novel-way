# Attach notes to passages through editor-mapped anchors

Accepted for ticket 12. Book schema 6 widens each note's anchor to
`chapter | range | detached`. A range names stable start/end block IDs and
UTF-16 offsets, plus a private excerpt (bounded to 240 code points by eliding
its middle) and up to 60 code points of context on each side. A detached
anchor keeps the last range as `previous` with reason `content-removed`.
Picture anchors remain ticket 13; schema 6 rejects them rather than guessing.

The editor adapter, not the domain, maps ranges. ADR 0001 already placed
anchors in a reversible ProseMirror document attribute, so insertion,
splitting, merging, formatting and partial deletion map them in the same
transaction as the text change. Mapping refreshes excerpt and context, so the
context kept on detachment is the text just before removal, not the text at
creation. A range that no longer encloses any characters becomes detached.
Nothing tries to find a new location for it.

Undo restores the whole attribute, which would drop or revert notes created or
reattached after the undone edit. Each tracked anchor therefore carries an
adapter-only stamp of its last explicit placement. On undo/redo, an anchor
whose stamp matches the restored value takes the restored value, for example a
deleted passage reattaching. A stamp mismatch means the anchor was placed
after the undone step, so it is mapped through the undo instead. Placement
(creation, reattachment, removal) is an attribute-only transaction outside
editor history. Text undo never reverses an explicit reattachment, and
placement never disturbs text history. Stamps are not persisted.

The session's `editDocument(document, anchors)` builds one snapshot with the
new document, the mapped anchors and dated activity. The existing fenced,
serialized queue commits it in one IndexedDB transaction. A failed save
retains prose and anchors together, and retry commits both. Document changes
without editor mapping keep an anchor only while it resolves to text equal to
its excerpt; otherwise it detaches. This covers the plain-text API and undoing
a note removal after the prose changed. Book validation requires every range
in live and trashed chapters to resolve to nonempty text. Unresolvable stored
anchors open in recovery instead of being stripped. Editor and canonical
excerpts share one string helper, and tests assert they agree.

Reattachment is explicit and keyboard-operable: select text, then choose
_Attach to selected passage_. Only that note's anchor changes; other notes and
all identities are preserved. _Go to passage_ selects the surviving text. It
also works in read-only tabs, where the adapter sets the DOM selection itself
because ProseMirror does not draw selections in non-editable views.

Notes, excerpts and context stay outside `manuscriptProjection` and word
counts. Schema 1–5 books normalize in memory to schema 6 without rewriting
their source. Schema 5 normalization keeps its writing preferences. Backup
format 1 accepts manifests 1–6 and exports 6. Database version 3, canonical
document version 1 and word-count version 1 are unchanged. No dependency or
destructive migration is added. JSON transfer remains ticket 15.
