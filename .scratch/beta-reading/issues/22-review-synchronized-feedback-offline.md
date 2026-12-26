# 22 — Review synchronized feedback offline

**What to build:** Let authors review previously downloaded feedback without a connection and see when each round was last synchronized. On reconnect, remove withdrawn contributions and apply current privacy choices.

**Blocked by:** 09 — Send and withdraw private feedback

**Status:** ready-for-agent

- [ ] Download the authorized author copy automatically while connected. Keep a validated local copy per library entry, round, version and reader. Show the last successful synchronization time, pending or failed updates and a clear offline state.
- [ ] Apply complete changes atomically. On interrupted downloads, quota errors or invalid data, keep the last good copy and timestamp, explain the failure and offer retry. Never overwrite local writing or report a partial update as current.
- [ ] On authorized reconnect, reconcile withdrawals and visibility changes before exposing updated results. Remove withdrawn content and respect private audiences in linked views. Never upload stale local responses to recreate them.
- [ ] Keep independent copies of the same portable book isolated. Respect book Trash, restoration and permanent removal without erasing online rounds or another entry’s records. Keep feedback outside ordinary book transfers.
- [ ] Test automatic sync, cold offline reopening, interrupted batches, duplicate delivery, lost authorization, a withdrawal while disconnected, conflicting old data and independent library entries.
