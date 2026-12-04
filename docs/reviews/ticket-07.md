# Ticket 07 implementation review

Baseline: `d7533dd`; reviewed implementation commit: `ee8f62f`.
Command: `git diff d7533dd...HEAD`.

## Standards

Two P2 findings from the independent standards reviewer:

- Initial preparation can remain stuck without a retry state. The deadline
  begins after registration/installation, so a stalled resource can leave retry
  hidden. AGENTS.md section 9 requires explicit, actionable error handling.
- Repair failures discard useful diagnostics. The worker sends only `failed`,
  losing the resource path and underlying network, integrity, or storage error.
  AGENTS.md section 9 requires sufficient diagnostic information in logs.

No consequential baseline-smell findings.

## Spec

One P2 finding from the independent spec reviewer:

- Missing essential assets do not produce an actionable state. Ticket 07 says
  “Partial cache preparation or missing assets produces an actionable state
  without modifying book storage.” Missing HTML or writing JavaScript prevents
  the application's own error UI from running. A license-file eviction test
  alone does not cover this case.

No scope creep identified.

Standards: 2 findings, worst P2. Spec: 1 finding, worst P2.

## Resolution and verification

All three initial findings were fixed. Registration, installation, and
verification share a two-minute deadline; abort removes page listeners and
closes verification ports. Worker repair failures log the original diagnostic.
An independent recovery page handles missing HTML, JavaScript, or CSS without
accessing book storage. The three corresponding browser regressions failed
against the original build and passed after the fixes in Chromium and Firefox.

Follow-up review found that navigation repair itself also needed a deadline.
Its fetches now receive an abort signal with a fifteen-second limit, with a
stalled-JavaScript repair regression. Final verification is recorded below.

Both reviewers confirmed their findings resolved. Standards: 3 findings resolved,
0 unresolved; worst original severity P2. Spec: 1 finding resolved, 0 unresolved;
worst original severity P2.

## Final verification

- Formatter/style check, ESLint/import-boundary/runtime-cycle checks and strict
  TypeScript passed. The production build passed with the existing large
  experiment-bundle warning.
- All 48 unit tests across 9 files passed. All 116 Chromium/Firefox browser
  regressions passed with application source held fixed.
- All 20 production offline checks passed across Chromium and Firefox, including
  full browser restart with the HTTP server stopped, edit/save/reopen,
  backup/restore, PDF worker/font resources, missing HTML/JavaScript, stalled
  repair, partial preparation, eviction and updates during unsaved editing.
- Combined coverage gates passed: 90.34% overall lines; critical
  manuscript/book/recovery/persistence code 91.24% lines, 96.53% functions and
  90.93% branches. Production offline behavior is verified separately through
  real browser journeys; the development coverage run does not instrument the
  generated production worker.

The initial full browser run was interrupted in one print test by a Vite
navigation during configuration changes; that test and the entire suite passed
with source held fixed. Firefox required running outside the restricted
subprocess environment. Restart tests use short temporary browser profiles to
avoid Windows storage path limits. A stalled-resource fixture was corrected to
distinguish initial bootstrap from repair requests. No tests were weakened or
skipped.
