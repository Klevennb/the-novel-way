# Keep footnotes inline in the chapter document

Accepted December 21, 2026 for citation ticket 02.

A footnote is reader-facing manuscript content, unlike a private note. Its
marker is an inline run `{ kind: "footnote", id, body }` placed among the
text runs of a paragraph, quotation or heading, so its position, order and
identity travel with the prose through splits, joins, deletion, undo and
redo. The body is trimmed plain text of up to 10,000 code units. The field
is not named `text`, so code that reads run text must handle markers
explicitly.

Document version 2 permits markers. Each chapter uses the oldest version
that can hold it: version 2 exactly when a marker is present, otherwise 1.
Existing chapters are never rewritten and need no storage upgrade. The book
schema does not change, because a book-level version would have to be
re-settled on every manuscript save. An older build therefore treats a book
with a footnoted chapter as unreadable, keeps it unchanged and offers its
recovery copy, rather than reporting it as newer. Transfers declare the
newest document version among all chapters and retained copies, and a
transfer declaring version 3 or later is refused as newer. Backup and
transfer formats are otherwise unchanged.

A marker counts as one position in note passage offsets, matching the
editor, and contributes no words. Neither does its body. Numbers are derived
in reading order within each chapter and are never stored. The reader and
print projections leave markers out until later tickets render them. The
plain-text editing path refuses chapters with footnotes rather than drop
them.

In the editor a footnote is an inline ProseMirror atom shown as a numbered
superscript. Arrow keys select it; Enter or a click opens a modal dialog to
read or edit it, and closing returns the cursor beside the marker. Escape
never discards typed text. Removal, insertion and edits are single undo
steps. Pasted clipboard markup containing markers goes through the existing
unsupported-paste decision, so a footnote is never silently re-created or
dropped by paste. Undo restores cut footnotes.
