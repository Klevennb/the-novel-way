# One backup action, with other downloads collapsed beside it

Accepted January 1, 2027 for writing-page ticket 05 (critique F18).
The maintainer chose a collapsed area on the writing page over a Bookshelf
section or a separate book settings page.

Below the chapter, the writing page offered four downloads that looked
alike: **Download full backup**, **Download backup of current book** in the
Transfer backup check, **Export JSON (pictures not included)** in Book
transfer, and the storage diagnostic under legacy recovery. Only the first
keeps everything an author needs to get their book back, yet all four had
the same weight and two of them were called a backup.

## Decision

- **Back up this book** is the one backup action on the writing page. It is
  the same full backup as before (`.novelway`, named after the book and its
  writing day); only its label changed. Restore (**Choose full backup**)
  stays beside it, unchanged.
- **More download options** is a collapsed `<details>` at the foot of the
  Book backup card. It holds, in order: **Book transfer** (export and import
  JSON), **Transfer backup check** (the checked backup that importing a
  transfer over the open book requires) and **Earlier books and legacy
  recovery** (the storage diagnostic and legacy copies). One line says what
  these files are for and points back to Back up this book.
- **Nothing was removed and no behaviour changed.** The transfer and
  replacement views are the same views. The app mounts them into a slot the
  backup view exposes (`moreDownloads`), ahead of legacy recovery. Their
  headings became level 3, under Book backup. Their hosts became plain `div`
  elements, not separate `aside` landmarks inside the backup landmark. Each
  section is still a region named by its heading.
- **The groups are parts of the card, not cards.** Hairline rules divide
  them. They have no border, background or radius of their own, following
  the craft floor's "nested cards are always wrong".
- **The save bar's Download recovery copy stays where it is.** It rescues
  unsaved writing when saving fails
  ([ADR 0052](0052-save-recovery-on-the-writing-page.md)). It is not a
  backup, and hiding it would make a failure harder to recover from.

## Consequences

- An author who scrolls to the backup card sees one download and one
  restore. Transfer and recovery files take one more click, which suits how
  rarely they are needed.
- On a fresh installation, importing a JSON transfer from the writing page
  also takes that click. **Import novel** on the Bookshelf remains the main
  way to add a transfer.
- Browser tests open the area with `openMoreDownloads` before using those
  controls. `more-downloads.spec.ts` checks each download from its new place,
  that the area starts collapsed and opens from the keyboard, and that it
  fits a 360 px screen.
