# Test suite resource and reliability analysis

December 13, 2026. Branch: `analysis/test-suite-memory`.
Source baseline: `1726b42`. This is an analysis and proposal; test configuration
and application behavior have not been changed.

Follow-up: options 1 and 2 have since been implemented. See the
[profile implementation and validation report](test-suite-profiles.md) for
current results, including unresolved behavioral failures. The analysis below
records the original baseline.

The [December 14 reassessment](test-suite-reassessment.md) supersedes the
remaining priority ranking with fresh measurements and diagnostic findings.

## Recommendation

Start with an explicit two-worker limit for local Vitest runs, with a one-worker
fallback. Keep Playwright at one worker. Then separate everyday browser checks,
coverage collection, and performance/stress checks. Preserve the complete
Chromium/Firefox and production-offline checks as release gates.

The reported out-of-memory failure was **not reproduced**. The exact failing
command and whether Windows, Node, or a browser exhausted memory remain unknown.
These recommendations address observed resource risks, rather than claiming a
confirmed leak. Deliberately exhausting the laptop's RAM was outside this audit.

## Inventory and measurements

The laptop reports 15.70 GiB RAM and eight logical processors. Free RAM was
4.25 GiB initially and about 4.2–5.4 GiB during the probes. Node is 22.16.0;
installed Vitest is 5.1.2 and Playwright is 1.65.2.

| Suite               | Current scope and behavior                                                |
| ------------------- | ------------------------------------------------------------------------- |
| Unit/application    | 420 tests in 54 files; all passed in bounded runs                         |
| Development browser | 485 discovered cases in 66 files: 244 Chromium, 241 Firefox               |
| Production offline  | 42 discovered cases in 12 files; not executed in this audit               |
| Coverage            | V8 unit coverage plus Chromium page coverage, combined by a custom script |

The following representative runs executed sequentially. The PDF probe is the
first test in `tests/browser/print.spec.ts`, generating a 1,200-word PDF. It is
not a proxy for the 150,000-word stress tests.

| Probe                                                             | Result     | Harness elapsed | Sampled peak working set |
| ----------------------------------------------------------------- | ---------- | --------------: | -----------------------: |
| All unit tests, one worker                                        | 420 passed |         30.26 s |                389.6 MiB |
| All unit tests, two workers                                       | 420 passed |         17.10 s |                869.7 MiB |
| Unit coverage, one test worker and one coverage-processing worker | 420 passed |         37.31 s |                757.7 MiB |
| Chromium PDF, coverage off, trace off                             | 1 passed   |          3.89 s |                694.0 MiB |
| Same PDF, coverage on, trace off                                  | 1 passed   |          4.33 s |                745.8 MiB |

A second two-worker run took 16.47 s and peaked at 773.7 MiB. Another successful
one-worker run took 27.22 s and peaked at 754.5 MiB. Working-set variation is
substantial; these are observations, not stable memory budgets or proof of a
particular percentage saving. Two workers consistently completed faster than
one in these runs. The seven-worker default was not benchmarked.

Measurement method: PowerShell sampled every 250 ms, summing working sets of
new `node`, `chrome`, `chrome-headless-shell`, and `firefox` processes relative
to the pre-run process inventory. Existing processes were excluded. This is an
approximation: it can miss short peaks and other executable names, include
unrelated new processes, and double-count shared resident pages. It does not
measure total committed memory or a process-tree-attributed high-water mark.
The browser pair reused the same existing Vite server, excluded from its totals.
The harness and raw logs remain in ignored `test-results/test-suite-analysis/`;
selected results are saved as [JSON measurements](../evidence/test-suite-analysis.json).

The initial sandboxed browser probe stalled without completing; its test worker
disappeared. It was stopped, including its server subprocesses. Both bounded
probes passed outside the sandbox. This environmental failure is not evidence
of an application leak or of the reported laptop exhaustion. An initial
sampler quoting error invalidated its free-memory fields; that run is excluded
from the table and saved measurements.

## Findings

1. **Vitest concurrency follows CPU count, not available RAM.**
   [vite.config.ts](../../vite.config.ts) sets no worker limit. The installed
   runner defaults to `availableParallelism() - 1` in run mode: seven workers
   here. Coverage processing independently defaults to eight concurrent tasks
   on this machine. Tests run with file isolation, which should be preserved
   until shared-state safety is demonstrated. These defaults are confirmed in
   the installed runner and [Vitest's worker documentation](https://main.vitest.dev/config/maxworkers).
   The bounded runs establish a usable alternative, not that seven workers
   caused the original failure.

2. **The everyday browser command always enables coverage.**
   [browser-tests.mjs](../../scripts/browser-tests.mjs) overwrites
   `BROWSER_COVERAGE` with `1` except in offline mode. Setting that environment
   variable to `0` before `npm run test:browser` does not disable collection.
   The [automatic fixture](../../tests/browser/fixtures.ts) accumulates
   Chromium coverage across navigations and serializes source text after each
   test. The small PDF probe alone produced a 1,425,996-byte JSON file containing
   107 source entries. Instrumentation added about 52 MiB to its sampled peak;
   the effect on a full or large-fixture run remains unmeasured.

3. **Serial Playwright execution still has several memory consumers.**
   [playwright.config.ts](../../playwright.config.ts) already sets `workers: 1`
   and `fullyParallel: false`. A test can nevertheless open multiple pages,
   spawn PDF workers, and launch another browser: the
   [release journey](../../tests/browser/release-journey.spec.ts) explicitly
   opens the other engine. Print generation and PDF inspection also use
   separate workers. Reducing Playwright worker count further cannot solve this.

4. **Tracing and stress work are mixed into ordinary behavioral validation.**
   `trace: "retain-on-failure"` records every run before discarding successful
   traces, as confirmed by [Playwright's trace modes](https://playwright.dev/docs/test-use-options#trace-modes).
   The normal suite includes 50,000/150,000-word PDF stress fixtures, release
   journeys, accessibility matrices, and performance checks with a 15-minute
   test timeout. Performance checks consume instrumented pages in normal
   Chromium runs; the viewer-memory test already uses an uninstrumented page.
   [Ticket 28](ticket-28.md) records a prior false memory-growth signal caused
   by coverage. Its page-heap measurements explicitly exclude workers and
   native memory, so they cannot diagnose whole-laptop exhaustion.

5. **Coverage and evidence artifacts are vulnerable to partial-run confusion.**
   Every browser invocation shares `test-results`; the development guide warns
   that later runs replace coverage inputs. Even a configured `--list` run
   replaced `results.json` during this audit with a report of skipped cases.
   The merge script has no run identity or proof that all expected tests passed.
   It parses one coverage file at a time, which is already a useful bound, but
   repeatedly converts the same source across test files.
   Separately, [record-evidence.mjs](../../scripts/record-evidence.mjs) accepts
   `measurements-` attachments while the release performance tests emit
   `release-measurements-`; those measurements are omitted. Its source baseline
   is also hardcoded to `720b6fc`. This is a reporting defect, not a measured
   memory cause. No checked-in release evidence was regenerated in this audit.

## Proposed solutions

| Option                                              | Concrete change                                                                                                                                                                                                                       | Benefit and tradeoff                                                                                                           | Scope                               |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------- |
| 1. Bounded local execution                          | Default Vitest to two workers; document one-worker fallback; cap coverage processing separately at one or two; retain isolation and Playwright's one-worker setting                                                                   | Small change with a demonstrated passing execution path; may take longer than unrestricted execution                           | Small; recommended first            |
| 2. Separate validation profiles                     | Add explicit browser behavior, coverage, and uninstrumented stress/performance commands; support disabling coverage in the wrapper; trace off locally with an explicit diagnostic rerun                                               | Avoids instrumenting expensive release measurements and makes focused validation practical; full release checks still required | Medium; recommended second          |
| 3. Make coverage collection more selective          | Use a measured, explicit coverage suite; deduplicate source text/conversion by source identity; preserve unit coverage for pure rules and real-browser coverage for persistence                                                       | Potentially reduces report size and conversion cost; requires proof that mappings and coverage gates retain their meaning      | Medium; profile before implementing |
| 4. Add reliable orchestration and resource evidence | One serial validation entry point; distinct output directories and run manifests; require successful, complete matching runs before merge/publication; record process-tree private bytes, working set, and available/committed memory | Prevents overlapping runs and misleading evidence; makes the next exhaustion diagnosable                                       | Medium; valuable alongside option 2 |

For option 2, keep a focused local path for the changed feature, a complete
Chromium/Firefox behavioral gate, and separate serial stress and production
offline gates. Use tags or explicit manifests with a discovery check proving
every current case belongs to a required gate. Keep real IndexedDB, migration,
restart, stale-save, backup/restore, and PDF artifact tests at their existing
integration seams. Do not replace these with broad mocks or smaller stress
fixtures to make a run cheaper.

For option 3, compare the same complete coverage population before and after
the change. Preserve the existing 80% overall line and critical 90% line/function,
80% branch thresholds. The audited unit-only coverage is 32.86% lines because
browser presentation and persistence are included in its denominator; it is not
the combined gate result. Dropping browser collection without replacing its
coverage contribution would not be a valid improvement.

For option 4, use Windows process-tree sampling so PDF workers and native
browser allocations contribute. Add bounded timeouts and cancellation that
clean up only the run's subprocesses. Keep CI jobs or remote runners optional:
they are useful for the full browser matrix, but core local testing should
remain available. There is currently no `.github` workflow in this checkout.

Increasing `--max-old-space-size` is not the first remedy: it allows each Node
process to consume more memory and does not constrain browser processes. A
larger heap should follow evidence of a Node heap limit with sufficient system
headroom. Disabling isolation or adding automatic retries would introduce
different reliability risks without identifying the original failure.

## Immediate commands and follow-up acceptance

Use these existing commands for the bounded configurations exercised here:

```powershell
npm test -- --maxWorkers=2
npm test -- --maxWorkers=1
npm run test:coverage -- --maxWorkers=1 --coverage.processingConcurrency=1
```

The audit used the equivalent installed Node CLI entry points. Its coverage
report was redirected with `--coverage.reportsDirectory` to preserve existing
coverage artifacts. For focused browser behavior without coverage today, bypass
the wrapper explicitly:

```powershell
$env:BROWSER_COVERAGE = '0'
$env:EXPERIMENT_PRODUCTION = '0'
node node_modules/@playwright/test/cli.js test tests/browser/print.spec.ts --project=chromium --grep=one.local.PDF --workers=1 --trace=off --reporter=line --global-timeout=90000 --output=test-results/focused-pdf
```

Before accepting implementation, repeat representative runs at least three
times with the same background workload, report both median time and peak
process-tree memory, and verify complete case discovery across the new gates.
Run all existing Chromium/Firefox, offline, and combined-coverage gates once
after changing the suite. Add regression tests for wrapper flags, artifact
validation, and evidence selection if those scripts change. No assertions,
fixtures, or thresholds should be weakened.

This audit executed bounded unit/coverage and two focused Chromium PDF checks.
Repository-wide formatting, lint (including architecture checks), type checking,
and the production build passed. The build reported the existing large-chunk
advisory. The full browser suite, Firefox behavior, production offline tests,
and combined coverage gate were not rerun for this documentation-only proposal.
The original out-of-memory scenario and total memory of large-fixture runs
remain unverified.
