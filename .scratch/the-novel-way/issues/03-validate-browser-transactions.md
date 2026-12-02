# 03: Validate transactional browser storage

**What to build:** Use an executable browser-storage experiment to prove that saves and staged restores either complete coherently or preserve the prior book.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] Exercise real IndexedDB transactions in Chrome and Firefox, committing content, note-anchor changes, activity, asset references, and revision together.
- [ ] Inject failure during a multi-record save and verify that all writes abort; success is reported only after transaction completion.
- [ ] Race writers against the same expected revision and verify that stale writes cannot overwrite the winner, including competing browser tabs.
- [ ] Interrupt restore staging before and around active-dataset handoff, restart, and verify that exactly one coherent active book remains accessible.
- [ ] Exercise quota/capacity failures and demonstrate preservation of the original dataset and incoming restore candidate.
- [ ] Supply reproducible automated assertions and measured results, select or reject the proposed storage adapter with evidence, and document the production contracts without claiming an in-memory substitute proves browser behavior.
