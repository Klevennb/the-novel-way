# 23 — Back up and restore rounds

**What to build:** Let authors restore shared versions and downloaded feedback from a full book backup and review them offline. Importing the file alone grants no online access.

**Blocked by:** 18 — Share an updated version, 22 — Review synchronized feedback offline

**Status:** ready-for-agent

- [ ] Include every saved shared version, selected pictures, original questions, downloaded feedback, author review data and last successful sync time available locally. Distinguish a last-synced copy from an archive verified complete. Never imply that missing online data was downloaded.
- [ ] Exclude active invitation links, activation credentials and unprotected recovery keys. Keep all beta reading records and credentials out of JSON book transfers, including retained history. Do not lose a separately supported opt-in encrypted key when extending the format.
- [ ] Version and validate the full backup. Preserve bounded decoding, picture checks, existing supported backups, safe additive import and verified replacement. A corrupt, incomplete, oversize or unsupported package must not silently discard records or damage an existing book.
- [ ] After restoration, show the last synchronization time and allow offline review. Restoring a duplicate creates independent local state. Require separate authorization before reconnecting and apply current withdrawals and privacy changes without republishing an older response.
- [ ] Round-trip a multi-version round and a legacy book. Test offline reopening, interrupted restore, duplicate import, corrupt or missing assets, transfer exclusions and reconnecting a backup made before a withdrawal. Verify ordinary manuscript and private note restoration.
