# 25 — Archive a closed round

**What to build:** Let an author explicitly archive a closed round only after proving a complete copy is available locally and in a full backup they select again. Keep the archive readable without the service.

**Blocked by:** 23 — Back up and restore rounds

**Status:** ready-for-agent

- [ ] Allow archiving only for a closed round. Retrieve every shared version, picture, questionnaire and outstanding response, including current withdrawals and visibility changes. Verify completeness against the authoritative round before offering removal.
- [ ] Download a full book backup, then require the author to choose that file again. Validate its contents and compare the exact book, round and complete current round state. A download request, JSON transfer, old backup or partial copy cannot authorize removal.
- [ ] Name the round and consequences before final confirmation. Recheck that it is still closed and unchanged when committing online removal. Refuse a stale verification, including a concurrent change or reopening. Never remove another round.
- [ ] Preserve the online copy on cancellation or failed verification. Handle interrupted requests with an explicit, recoverable outcome. After confirmed removal, show Archived and support offline review and restoration from the verified backup without trying to republish it.
- [ ] Test the full close-to-archive journey, missing data, insufficient space, a different book, wrong round, stale file, failed download, reopen during verification, interrupted confirmation and offline restoration from the selected file.
