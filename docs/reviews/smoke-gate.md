# Smoke gate verification

Verified December 14, 2026 on `analysis/test-suite-memory`.

Run `npm run test:smoke` before the longer validation commands. The gate reuses
four existing cases in both Chromium and Firefox:

- Saving and reopening Unicode prose in a fresh browser context.
- Persisting prose through a real browser shutdown and restart.
- Retaining the latest draft through a failed save, downloading recovery,
  retrying, and reopening the saved result.
- Generating and inspecting a small PDF, including text, chapter destinations,
  page totals, and exclusion of private content.

All eight cases must be discovered and must pass once. The required identities
live in `scripts/smoke-test-selection.mjs`; the profile checker also verifies
that these cases remain ordinary behavior in the complete release gate.
The browser run uses one worker, no retries, failure limit one, and a two-minute
global timeout. Preflight discovery is separately limited to 30 seconds.
Coverage is forced off, and tracing is off by default.

The wrapper removes the previous smoke JSON report before discovery and checks
the fresh execution report before announcing success. A real filtered run was
rejected with exit code 1 before launching browsers, and the old report was
confirmed absent. Unit tests additionally reject missing, duplicated, skipped,
expected-failure, incomplete, interrupted, and retried results. Use the normal
browser profile for focused diagnostics rather than narrowing the smoke gate.

| Complete run | Passed | Command wall time, including preflight |
| ------------ | -----: | -------------------------------------: |
| 1            |      8 |                                45.80 s |
| 2            |      8 |                                42.65 s |
| 3            |      8 |                                42.40 s |

All 24 executions passed. Median command time was 42.65 seconds on this laptop;
this is measured evidence, not a performance guarantee. No V8 coverage files or
trace archives were produced by the default gate.

The full unit suite passed: 460 tests in 57 files. Formatting, lint and
architecture checks, strict TypeScript, profile discovery, and the production
build passed. The build retained its existing large-chunk advisory. The full
release population remains 485 browser cases, with 42 separate offline cases.

The complete browser/offline matrix was not repeated for this test-runner
change. Passing smoke does not resolve the previously documented progress,
replacement-history, or offline-transfer failures and does not replace the
release gates. Their investigation remains separate work.

See the [development guide](../development.md#testing-and-quality-checks) for
commands and [smoke-gate.json](../evidence/smoke-gate.json) for measured results.
