# Cite book citations from chapters by identity

Accepted December 22, 2026 for citation ticket 03.

A citation reference is one place in a chapter that cites a source from the
book's citations. It is an inline run `{ kind: "citation", id, citationId }`
beside text runs and footnote markers. It stores only the citation's
identity, never a copy of its details, so editing a citation changes every
reference in every chapter at once. Each reference has its own marker
identity, so the same source can be cited many times. Retargeting or
removing one reference leaves the others and the citation untouched.

References share the chapter's footnote sequence: footnotes and references
are numbered together from 1 in reading order. Like footnotes, a reference
is one position in passage offsets and contributes no words.

Document version 3 permits references. Each chapter uses the oldest version
that can hold it: 3 when any reference is present, otherwise 2 when a
footnote is present, otherwise 1. Existing chapters are never rewritten.
A separate version keeps ticket 02 builds from accepting a document they
cannot interpret. Such a build treats the chapter as unreadable, keeps it
unchanged and offers its recovery copy. Transfers declare the newest
document version among all chapters and retained copies, and refuse
version 4 or later as newer. The book schema and the backup and transfer
formats are unchanged.

References are never dropped or redirected silently:

- Deleting a citation is refused while an active or trashed chapter cites
  it. The message names those chapters. After their references are
  removed, the citation can be deleted.
- Recovering a chapter from a restore point brings back any citation it
  cites that was deleted since. A citation still in the book keeps its
  current details.
- A reference whose citation is missing stays valid stored content. This
  can happen after undo, or in imported or older data. Opening it explains
  that the source is missing and offers to choose a source or remove the
  reference. Book validation does not require references to resolve,
  because refusing such a book would lock away its text.

In the editor a reference is the same ProseMirror atom as a footnote, with
a `citationId` attribute. It therefore shares numbering, keyboard
selection, Enter and click activation, identity repair on paste, and
undo. **Cite source** opens a dialog that lists the book's citations. When
the collection is empty, the dialog links to the Citations and references
page. Going back from that page resumes citing at the same cursor
position. Opening a reference shows the citation's current details from
the book. The marker stores no tooltip, so the editor never shows stale
details.

The reader and print projections leave references out, as they do
footnotes, until tickets 05 and 06 render them.
