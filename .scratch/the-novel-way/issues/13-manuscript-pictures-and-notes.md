# 13: Place and annotate manuscript pictures

**What to build:** Insert movable pictures or placeholders between paragraphs, describe and caption them, and keep private notes attached to each picture occurrence.

**Blocked by:** 12: Attach notes to passages.

**Status:** ready-for-agent

**Completed:** 2026-12-09

- [x] Accept validated JPEG, PNG, and WebP uploads, retain original bytes using stable asset references, and generate local derivatives without remote hotlinks.
- [x] Add, move, replace, and remove picture blocks and empty placeholders using pointer or keyboard controls; require alt text or an explicit decorative designation.
- [x] Support optional captions and small/medium/full-text-width choices while retaining aspect ratio; placeholders stay outside reading content and word counts.
- [x] Attach notes to stable picture-block identities; movement retains attachments, removal detaches notes without deleting them, and undo/recovery preserves relationships.
- [x] Commit validated content, media references, note changes, caption word-count activity, and revision coherently; interrupted uploads and quota failures preserve the current manuscript and usable recovery state.
- [x] Extend full backups and chapter recovery with media bytes/hashes; protect assets referenced by live content, trash, history, or staging.
- [x] Test image validation, upload failure, keyboard movement, captions, alt/decorative states, note detachment, undo/redo, reopen, and complete backup/recovery fidelity.
- [x] Run the formatter, lint, TypeScript checks, relevant automated tests and applicable browser journeys, and the production build; meet the project's coverage standards and update affected documentation. Extend available backup, JSON transfer, recovery, and offline checks for any newly persisted data or assets.

## Comments

Implemented manuscript pictures in book schema 7, database version 4 and
backup format 2. Uploads are checked by signature and size, decoded locally,
given a display derivative, and stored as immutable assets with SHA-256 hashes
before any picture block refers to them. Every save verifies those references
in its transaction. The Pictures panel and editor (Alt+Up/Down) insert, move,
replace and remove pictures and placeholders. Each picture needs alt text or
the decorative flag, and has an optional caption (counted as manuscript
words) and a small, medium or full width. Placeholders stay out of the
projection and counts. Notes attach to picture block IDs: they follow moves,
replacement and placeholder filling, detach on removal and reattach on undo.
Failed, interrupted and quota-failed uploads leave the chapter unchanged, and
the dialog keeps its entries for a retry. Full backups carry and re-verify
the picture bytes referenced by the active book, trash and recovery copies,
and staging stores them before activation. Assets are never deleted
(reclamation is ticket 26).

Final verification:
- 140 unit tests, 196 Chromium/Firefox development checks and 22 production
  offline checks passed.
- The combined coverage gate passed (critical 95.9% lines, 90.19% branches).
- The formatter, lint/boundaries, strict TypeScript and the production build
  passed.

See `docs/adr/0012-manuscript-pictures.md` and `docs/reviews/ticket-13.md`
for the decision, fixed defects and limitations.
