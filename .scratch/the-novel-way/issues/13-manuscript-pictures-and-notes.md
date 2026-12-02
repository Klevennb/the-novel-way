# 13: Place and annotate manuscript pictures

**What to build:** Insert movable pictures or placeholders between paragraphs, describe and caption them, and keep private notes attached to each picture occurrence.

**Blocked by:** 12: Attach notes to passages.

**Status:** ready-for-agent

- [ ] Accept validated JPEG, PNG, and WebP uploads, retain original bytes using stable asset references, and generate local derivatives without remote hotlinks.
- [ ] Add, move, replace, and remove picture blocks and empty placeholders using pointer or keyboard controls; require alt text or an explicit decorative designation.
- [ ] Support optional captions and small/medium/full-text-width choices while retaining aspect ratio; placeholders stay outside reading content and word counts.
- [ ] Attach notes to stable picture-block identities; movement retains attachments, removal detaches notes without deleting them, and undo/recovery preserves relationships.
- [ ] Commit validated content, media references, note changes, caption word-count activity, and revision coherently; interrupted uploads and quota failures preserve the current manuscript and usable recovery state.
- [ ] Extend full backups and chapter recovery with media bytes/hashes; protect assets referenced by live content, trash, history, or staging.
- [ ] Test image validation, upload failure, keyboard movement, captions, alt/decorative states, note detachment, undo/redo, reopen, and complete backup/recovery fidelity.
- [ ] Run the formatter, lint, TypeScript checks, relevant automated tests and applicable browser journeys, and the production build; meet the project's coverage standards and update affected documentation. Extend available backup, JSON transfer, recovery, and offline checks for any newly persisted data or assets.
