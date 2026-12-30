# 01 — Explain save failures in plain words

**What to build:** Replace raw storage error names in the save bar with plain messages and a next step, announce saving once, and return focus to the text after Retry save. (F13, F21 in part, F22)

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**Completed:** 2026-12-30

- [x] Map storage failures (quota, unknown, blocked, version change) to plain messages that say what happened and what to do, such as freeing space or downloading a recovery copy. Keep the raw error name in development logs only.
- [x] Announce saving through one live region for chapter text and notes together. Announce failures and recovery, not every routine "Saved".
- [x] After Retry save succeeds, return focus to the chapter text where the cursor was.
- [x] Unit tests cover the message mapping, including an unrecognized error. Browser tests cover a failure message, a single announcement for one pause in typing, and focus after Retry save.
