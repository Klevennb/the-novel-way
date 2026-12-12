# 03: Validate transactional browser storage

**What to build:** Use an executable browser-storage experiment to prove that saves and staged restores either complete coherently or preserve the prior book.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

**Completed:** 2026-12-02

- [x] Exercise real IndexedDB transactions in Chrome and Firefox, committing content, note-anchor changes, activity, asset references, and revision together.
- [x] Inject failure during a multi-record save and verify that all writes abort; success is reported only after transaction completion.
- [x] Race writers against the same expected revision and verify that stale writes cannot overwrite the winner, including competing browser tabs.
- [x] Interrupt restore staging before and around active-dataset handoff, restart, and verify that exactly one coherent active book remains accessible.
- [x] Exercise quota/capacity failures and demonstrate preservation of the original dataset and incoming restore candidate.
- [x] Supply reproducible automated assertions and measured results, select or reject the proposed storage adapter with evidence, and document the production contracts without claiming an in-memory substitute proves browser behavior.

## Comments

Implemented as a runnable fixture experiment. Evidence, evaluated versions, limits, and decisions: [phase-0 report](../../../docs/experiments/phase-0.md). Production features remain in tickets 04–28.
