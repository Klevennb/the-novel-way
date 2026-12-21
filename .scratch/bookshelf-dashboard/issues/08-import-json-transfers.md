# 08 — Import JSON transfers through the same flow

**What to build:** Add an existing JSON book transfer to the bookshelf through the same preview and duplicate-resolution flow as full backups, while clearly explaining omitted pictures.

**Blocked by:** 07 — Import full backups as independent books.

**Status:** ready-for-agent

**Completed:** 2026-12-20

- [x] Extend Import novel to admit supported JSON transfer files using the existing bounded decoder and schema/reference validation. Do not fetch external resources or accept partial/unknown content silently.
- [x] Reuse the shared preview, duplicate matching, Open existing novel, and Import as a separate copy behavior. Both supported formats add entries without replacing another book.
- [x] Preserve text, semantic formatting, chapter structure, notes/anchors, idea boards, mind maps, activity, goals, settings, trash, and retained textual recovery history according to the transfer contract.
- [x] Show omitted-picture counts and descriptions. Preserve picture block identity and reattachment behavior; never resolve omitted pictures against coincidentally matching local assets.
- [x] Do not count imported manuscript text as new writing. Keep reading/print settings and recovery associations local to the imported entry, including when source portable IDs match.
- [x] Validate/stage/activate atomically. Cancellation, malformed/truncated JSON, unsupported versions, insufficient space, or interruption preserves source files and every existing entry without a partial card.
- [x] Browser tests round-trip transfers between independent entries/profiles, including Unicode, formatted text, omitted-picture notes, duplicate copies, failed activation, and unchanged source picture bytes.
- [x] Update import/recovery documentation and run formatter, lint/boundary checks, type checking, relevant tests, and production build.
