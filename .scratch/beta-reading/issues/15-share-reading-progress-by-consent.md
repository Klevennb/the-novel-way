# 15 — Share reading progress by consent

**What to build:** Let readers decide whether an author can see limited reading progress. Remember their exact place locally either way.

**Blocked by:** 05 — Read through a personal link

**Status:** ready-for-agent

- [ ] Explain the choice before reading, default to private and keep it reversible through Privacy & sharing. A reader can continue without opting in. Show Progress private to the author whenever permission is absent.
- [ ] With consent, share only whether reading has started, the current chapter and completion percentage for that reader, round and version. Keep exact positions, time spent, last activity, scrolling and paragraph-level behavior out of progress reports, logs and notifications.
- [ ] When consent is withdrawn, stop reporting, remove author visibility and prevent queued updates from restoring it. Retain the reader’s local place and preferences.
- [ ] Test the default and opt-in network payloads, author display, reversal during an outage, stale updates, reopening on the same device and isolation across readers and versions. Confirm no behavioral tracking is needed to resume locally.
