# Ticket 05 implementation review

Reviewed against `4594b25ba1d2d5aca4ca6ef6d364a6a9b22c432f` on December 4, 2026. Scope: [protect writing across tabs and navigation](../../.scratch/the-novel-way/issues/05-protect-tabs-and-navigation.md). Standards and spec reviews ran independently using the code-review skill. Both initially stopped at a usage limit and were resumed before completion.

## Standards

- **High — navigation protection remained disabled after returning to a cached page.** The writing view set its navigation-suppression flag when leaving but did not reset it on a cached-page return. Later drafts could bypass internal navigation and unload protection, violating AGENTS.md section 8 and ADR 0004. **Resolved:** resume resets suppression on pageshow, and beforeunload consumes a deliberate navigation permit for one attempt only. Real-browser regressions cover canceled native navigation and the persisted pageshow event. The latter uses a controlled navigation port so coverage does not depend on test-browser BFCache eligibility; it is not a measurement of actual cache-hit rates.
- **Medium — asynchronous save-and-continue bypassed the error boundary.** A navigation-port error after awaiting a save escaped as an unhandled rejection and left the button disabled, violating AGENTS.md section 9. **Resolved:** asynchronous dialog actions catch failures, close blocking dialogs before exposing recovery controls, and restore disabled controls in finally. Both browsers reproduced the failure before the fix and passed afterward.

The standards reviewer confirmed both fixes and reported no unresolved findings or additional baseline smells.

## Spec

No spec findings. The implementation covers transactional owner/generation/revision fencing, read-only refresh without notifications, retained losing drafts with separate committed copies, cancellable navigation during saves, lifecycle warnings, and recovery controls outside the guarded editor region. Dialog and conflict focus handling matches the criterion. No scope creep found.

Standards: 2 findings, 0 unresolved; worst original issue was navigation suppression surviving a cached-page return. Spec: 0 findings.

## Verification

- Formatter/check, ESLint, import-boundary/runtime cycle checks, and strict TypeScript passed.
- Full unit suite: 33 tests passed across 7 files. Controlled clocks and persistence ports cover ownership loss during a save, typed conflicts, retained recovery, temporary control-check failures and unsupported remote content.
- Full browser suite: 101 checks passed in Chromium and Firefox. New cases cover simultaneous ownership claims/writers, missing notifications with polling refresh, owner loss/takeover, stale retries, generation fencing after reacquisition, navigation during saving, cancellation of a pending navigation, native unload cancellation, persisted pageshow, navigation-port failure, editor-render failure and retained conflict downloads. Existing editor, print, storage, recovery and browser-process restart checks remain passing.
- Combined coverage gates passed: 94.61% overall lines; critical manuscript/book/persistence 95.36% lines, 98.38% functions and 91.11% branches. The save session and browser writing repository each have 100% line coverage. Pure workspace/control logic uses unit coverage; browser adapters use the real-browser coverage seam.
- Production build passed. The pre-existing large experiment-bundle warning remains.
- Production offline suite: all 4 checks passed across both browsers. The extended writing journey loads both tabs before going offline, saves locally, refreshes the read-only tab, transfers editing ownership, saves from the new owner, downloads recovery data and verifies reopening after network restoration. Existing offline PDF and fixture-storage checks passed. Offline startup remains ticket 07.
- The additive database version 1 to 2 upgrade preserves the original book payload and revision, then competing claims select exactly one writer. No destructive content migration was introduced.

No assertions were weakened or skipped. An early native-dialog test waited on the action blocked by that dialog; its harness was corrected to handle the dialog concurrently. Review regressions were observed failing before their fixes. The final full suite held application source unchanged.

## Data continuity and limits

Ownership records coordinate local browser sessions and are excluded from recovery downloads and future portable book snapshots. Recovery envelopes retain the losing draft, committed conflict snapshot, and drafts retained after explicit recovery; conversion failures can additionally preserve raw textarea text. Full backup and JSON transfer import remain separate tickets; there are no new assets to extend through those unfinished codecs.

Polling and lifecycle notifications can be delayed or suppressed by browsers. Transactional checks remain authoritative. Clean pagehide release is best effort; explicit takeover is available after an owner closes or crashes. Unsaved process memory and browser unload warnings cannot guarantee recovery after every crash or forced shutdown. No new dependencies were added.
