# 15: Transfer a book through JSON

**What to build:** Move a book between computers through one JSON file that preserves authoring material and picture locations while explicitly omitting picture files.

**Blocked by:** 13: Place and annotate manuscript pictures; 14: Start another book without losing the current one.

**Status:** ready-for-agent

**Completed:** 2026-12-09

- [x] Expose Export JSON and Import JSON in book settings, with import available during onboarding; label the format Pictures not included and preview title, chapter count, and omitted-picture count.
- [x] Export a versioned, validated immutable snapshot preserving stable IDs, manuscript formatting/order/statuses/targets, notes/anchors, brainstorming, goals/activity, preferences, trash, and retained textual recovery history supported by the current schema.
- [x] Exclude picture bytes, base64 data, thumbnails, object URLs, PDF caches, and session ownership throughout live content and history; exporting leaves source pictures untouched.
- [x] Preserve picture block identities, positions, captions, alt/decorative state, width, and source metadata as explicitly omitted sources with no live asset reference; never match them implicitly to destination assets.
- [x] Reattach a picture in the editor without changing block identity or detaching its notes. Reader-facing projections retain captions but omit absent images; distinguish omission from corruption and empty placeholders.
- [x] Validate format/version, bounded size/nesting, IDs, and all references before staging; never fetch external resources described in the file.
- [x] Import directly into a fresh installation or use verified full-backup replacement for an existing book; failed, interrupted, truncated, future-version, or quota-limited imports preserve current content and do not credit imported words as new activity.
- [x] Invalidate derived print artifacts and show an omitted-picture summary. Test Chrome-to-Firefox and reverse transfers, re-export, private notes/history, source-image preservation, and failed replacement.
- [x] Run the formatter, lint, TypeScript checks, relevant automated tests and applicable browser journeys, and the production build; meet the project's coverage standards and update affected documentation. Extend available backup, JSON transfer, recovery, and offline checks for any newly persisted data or assets.

## Comments

Implemented in book schema 8 with JSON transfer format 1. A picture block
holds either a stored `assetId` or explicit `omitted` source details (name,
type, size, dimensions, hash), never both. Export reads the full-backup
snapshot and omits every picture file in the active book, trash and retained
copies, without touching stored pictures. Decoding bounds size and nesting
and validates the whole file before staging. Import goes directly into an
empty installation (staging refuses if a book appears meanwhile). Over an
existing book it requires the verified full-backup handoff from ticket 14.
Activity is kept, not credited. Retained copies that differ from local ones
only by picture sources are not re-imported. Omitted pictures show a distinct
editor notice and keep captions in projections and print. "Reattach picture
file…" keeps block identity and notes. No production print artifacts exist
yet; importing reopens a new dataset.

See `docs/adr/0014-json-book-transfer.md` and `docs/reviews/ticket-15.md`.
