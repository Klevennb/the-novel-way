# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

**Primary: the maintainer, writing their own novels.** The Novel Way is built first around one author's real use: developing a book from early ideas to a finished manuscript, mostly at a desktop, in Chrome or Firefox.

**Secondary:**

- **Other authors.** They are welcome, including the planned beta reading pilot of about 25 authors, but the maintainer's own writing comes first when needs conflict.
- **Beta readers.** They are invited by an author to read a shared round and respond to it. They have no account or sign-in page, and may arrive on a phone from a link.

## Product Purpose

The Novel Way is a writing and reading workspace for novels. An author can brainstorm, draft chapters, keep private notes beside the prose, read the work as a book, export a PDF and share chapters with beta readers.

Success means the author can take a book all the way from first idea to finished manuscript in one place, and never loses writing along the way.

## Positioning

**From idea to finished book, in one workspace.** Planning, drafting, private notes, book-like reading, PDF export and beta reading all work from the same manuscript. Fixed-page reading, the PDF and the progress page counts use the same print layout, so the author sees the real book while writing it.

Two supporting strengths:

- **The writing stays with the author.** Books live in the browser, work offline and need no account. Only what the author chooses to share in a beta reading round leaves the device.
- **Momentum.** Optional adaptive goals and progress tracking help an author finish a draft.

## Operating Context

- **Start:** My Novels (the bookshelf) lists books by most recently opened. A new book needs only a title, and can start blank or from a light or guided three-act outline.
- **Write:** each chapter has its own editing surface with pictures, citations, footnotes and private notes. Reopening a book resumes the last edited chapter.
- **Plan:** each book has an idea board and separate named mind maps.
- **Read and print:** the author switches between scrolling chapters and fixed pages, then exports a PDF with a chosen print layout.
- **Share:** the author opens a beta reading round and invites readers by personal or general link.
- **Protect:** autosave, restore points, and full `.novelway` backups the author keeps outside the browser.

Authoring is designed for desktop first. Reading is designed for phones as well.

## Capabilities and Constraints

- **Local-first.** Core writing, reading, export and backup work without internet access, accounts or third-party services. Offline use requires a production build that has finished preparing.
- **Data integrity comes first.** Never silently discard writing. Always distinguish unsaved, saving, saved and failed states, and offer recovery when saving fails.
- **Browsers:** Chrome and Firefox. The app is structured for a possible Windows desktop version later; its packaging is undecided.
- **Browser storage has limits.** A book belongs to one browser profile and one exact address. Clearing site data can remove it, so the product must keep prompting for outside backups.
- **Transfers:** a full backup includes pictures; a JSON transfer leaves out the picture files.
- **Export:** PDF only. Word and EPUB import or export are not supported.
- **Private material stays private.** Notes, brainstorming, goals and chapter status never appear in the reader, the PDF or a beta reading round.
- **Beta reading is in progress.** Authors can publish, schedule, close and reopen rounds, invite readers by personal or general link, and approve access requests. Reader feedback, questions, discussions, reader PDFs, updated versions and round archiving are planned, not built. The pilot must run at $0 a month.
- **Terminology:** follow [GLOSSARY.md](GLOSSARY.md). The bookshelf calls books "novels"; engineering documents say "book".

**Open decisions**

- Public release sign-off waits on a manual Firefox screen-reader check.
- [AGENTS.md](AGENTS.md) still calls this a "single-novel" application. The product now holds many novels, each independent.

## Brand Commitments

- The name is **The Novel Way**.
- Use original product wording. Material in `reference/` is loose guidance and its wording must not be copied.
- Support a focused writing challenge without naming any external writing challenge in the product.

## Evidence on Hand

- The working app, with the [user guide](docs/user-guide.md) and [changelog](CHANGELOG.md).
- Measured limits and checks in [docs/reviews/](docs/reviews/) and [docs/evidence/](docs/evidence/).
- Bookshelf mockups and notes, and the beta reading design, in [docs/design/](docs/design/).

There are no testimonials, user counts, press, case studies or pricing. Do not invent them.

## Product Principles

1. **The writing is irreplaceable.** When safety and convenience conflict, protect the text and tell the author plainly what happened.
2. **One manuscript, many views.** Editing, reading, printing and sharing are views of the same book and must agree with each other.
3. **Build for real use first.** Prefer what helps the maintainer finish a novel over speculative features for a wider market.
4. **Sharing is a deliberate act.** Nothing leaves the device unless the author chooses it and can see exactly what readers will receive.
5. **Goals help, never gate.** Targets, templates and progress are optional and never block writing.

## Accessibility & Inclusion

- The target is **WCAG 2.2 AA** for the app, including the beta reader's pages. This is a standard to work to, not a claim of verified conformance.
- Automated checks already cover keyboard use, focus, contrast, doubled text size, reduced motion and touch targets, at widths from 360 pixels to desktop.
- Every drag interaction needs a keyboard equivalent.
- **Known exception:** exported PDFs are untagged. The scrolling reader is the accessible way to read a book.
