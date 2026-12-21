# 09 — Customize covers and preserve them in backups

**What to build:** Add, replace, or remove a novel's optional cover image in book settings and display it on the bookshelf, with reliable preservation in full backups and explicit omission in JSON transfers.

**Blocked by:** 08 — Import JSON transfers through the same flow.

**Status:** ready-for-agent

**Completed:** 2026-12-20

- [x] Keep default pale title covers with small color accents for every book without an image. Custom covers are optional and never gate creation or writing.
- [x] Provide accessible upload, change, and remove controls in the selected book's settings. Reject invalid, unsupported, or oversized images with an actionable error while retaining the previous cover.
- [x] Reuse validated image processing and stable media references where suitable. Store cover presentation separately from manuscript content; cover changes never alter prose, word counts, notes, or document structure.
- [x] Persist cover changes safely and refresh the correct card across reloads and relevant cross-tab changes. Missing image bytes yield an accessible title-based fallback rather than a broken card.
- [x] Record the cover persistence/portability decision in an ADR before changing codecs. Full backups include verified cover bytes and settings; JSON transfers preserve explicit omitted-cover metadata without embedding image bytes.
- [x] Version only contracts that change and retain admission of earlier backups/transfers without covers. Extend previews and restoration to preserve the new information, including independent imported copies.
- [x] Extend reference tracking to covers in stored entries, retained snapshots, and stages, including trashed entry states. Replacing or removing a cover cannot prematurely reclaim bytes used elsewhere.
- [x] Test settings failures, reload, replacement/removal, full-backup round trips, JSON omission, old formats, asset collisions, and shared-reference retention using real persistence where appropriate.
- [x] Update documentation and run formatter, lint/boundary checks, type checking, relevant tests, and production build.
