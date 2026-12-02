# 15: Transfer a book through JSON

**What to build:** Move a book between computers through one JSON file that preserves authoring material and picture locations while explicitly omitting picture files.

**Blocked by:** 13: Place and annotate manuscript pictures; 14: Start another book without losing the current one.

**Status:** ready-for-agent

- [ ] Expose Export JSON and Import JSON in book settings, with import available during onboarding; label the format Pictures not included and preview title, chapter count, and omitted-picture count.
- [ ] Export a versioned, validated immutable snapshot preserving stable IDs, manuscript formatting/order/statuses/targets, notes/anchors, brainstorming, goals/activity, preferences, trash, and retained textual recovery history supported by the current schema.
- [ ] Exclude picture bytes, base64 data, thumbnails, object URLs, PDF caches, and session ownership throughout live content and history; exporting leaves source pictures untouched.
- [ ] Preserve picture block identities, positions, captions, alt/decorative state, width, and source metadata as explicitly omitted sources with no live asset reference; never match them implicitly to destination assets.
- [ ] Reattach a picture in the editor without changing block identity or detaching its notes. Reader-facing projections retain captions but omit absent images; distinguish omission from corruption and empty placeholders.
- [ ] Validate format/version, bounded size/nesting, IDs, and all references before staging; never fetch external resources described in the file.
- [ ] Import directly into a fresh installation or use verified full-backup replacement for an existing book; failed, interrupted, truncated, future-version, or quota-limited imports preserve current content and do not credit imported words as new activity.
- [ ] Invalidate derived print artifacts and show an omitted-picture summary. Test Chrome-to-Firefox and reverse transfers, re-export, private notes/history, source-image preservation, and failed replacement.
- [ ] Run the formatter, lint, TypeScript checks, relevant automated tests and applicable browser journeys, and the production build; meet the project's coverage standards and update affected documentation. Extend available backup, JSON transfer, recovery, and offline checks for any newly persisted data or assets.
