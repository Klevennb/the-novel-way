# Test suite reassessment after improvements 1 and 2

December 14, 2026, on `analysis/test-suite-memory`. This reassessment uses the
current working tree, new bounded runs, isolated diagnostic probes, and the
previous complete matrix. It does not implement further changes to application
code, test cases, runner configuration, or thresholds.

**Recommendation:** keep the worker limits and profile separation. Prioritize
contract-correct fixtures and UI lifecycle/selection reliability next, followed
by trustworthy validation orchestration. Coverage deduplication is primarily an
artifact-size improvement, with a small ceiling on total validation-time savings.

## What was rerun

| Fresh check                                                                                           | Result                                                                                            |
| ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Default two-worker unit suite                                                                         | 443 passed; 16.77 s; sampled peak 887.4 MiB                                                       |
| One-worker fallback                                                                                   | 443 passed; 27.89 s; sampled peak 754.3 MiB                                                       |
| Profile discovery                                                                                     | Passed: 444 everyday, 238 coverage, 11 stress, 485 complete development-browser, 42 offline cases |
| Original progress corruption case, twice per browser                                                  | 4 failed                                                                                          |
| Original Light-outline release journey, Chromium                                                      | Failed earlier at the passage-note excerpt: expected `roofs`, received `roof`                     |
| Original offline transfer, twice per browser                                                          | Chromium 2 passed; Firefox 2 failed                                                               |
| Identity-preserving future-schema diagnostic                                                          | Passed: recovery presentation shown, schema 999 retained                                          |
| Original partial corruption, diagnostic expectations                                                  | Passed: identity fence rejected it, last-known progress and error message retained                |
| Minimal replacement/legacy-boundary diagnostic                                                        | Passed: prior book listed in legacy recovery rather than current restore points                   |
| Offline diagnostic using locator-based activation and a dialog-readiness assertion, twice per browser | 3 passed, 1 Firefox failure before file selection                                                 |

Diagnostic cases were temporary copies under ignored
`test-results/suite-reassessment/`; existing tests were not edited. The offline
comparison is too small to establish a statistical improvement. Its remaining
failure disproves the idea that changing the activation helper alone fixes it.

Memory figures use the earlier 250 ms sampler: a sum of working sets for new
matching Node/Chrome/Firefox processes, excluding pre-existing processes. It can
miss peaks, omit other executable names, include unrelated new processes, and
count shared pages repeatedly. These are not private-commit or full process-tree
budgets. This was one fresh pair of unit runs, not a controlled benchmark series.
The laptop has 15.70 GiB RAM; sampled free RAM around these runs was about
4 GiB. No out-of-memory failure was reproduced.

The full browser/offline matrix and production build were not repeated in this
assessment. Their previous results remain in the
[implementation report](test-suite-profiles.md). The application suite is still
not fully green; focused successes do not establish a clean complete baseline.

## Updated findings

### 1. The progress failure exercises a different boundary than its expectation

[progress.spec.ts](../../tests/browser/progress.spec.ts) replaces the entire book
payload with `{ schemaVersion: 999 }`, removing its portable identity while
leaving the library entry and association intact. `BookContext.load` rejects
that mismatch before document-version handling. Progress then retains its
last-known figures and presents a refresh error, as its failure path specifies.

The diagnostic preserving the book's identity while changing only its schema
reached **This book needs recovery** and left schema 999 untouched. A second
diagnostic using the original partial payload confirmed the identity-fence
error and last-known display. This is strong evidence to split the test into
unsupported-schema and inconsistent-entry cases, with different expectations.
Do not weaken the repository's identity checks to satisfy the old fixture.

### 2. Replacement expectations have drifted from an accepted architecture decision

[ADR 0028](../adr/0028-entry-bound-authoring-and-recovery.md) places earlier books
in **Earlier books and legacy recovery**, separately from the selected book's
restore points and exports. The existing release journey still expects
`Restore whole book: Release book` in the current restore-point presentation.

A minimal replacement probe found the prior book's review actions in
`#legacy-copies`, without that title in current restore actions. Update the
journey to exercise the legacy review/restore path, checking preserved content,
identity, and the replacement book's safety copy. A visible old title alone is
not sufficient proof of recoverability. This reassessment checked listing and
separation, not a complete legacy restore with byte-for-byte content comparison.

The fresh full-journey attempt failed earlier (`roof` versus `roofs`), so it did
not retest the final history assertion. Passing traced runs from the previous
comparison should not be treated as proof that the old expectation is correct.

### 3. Readiness corrections need to cover shared actors, not just individual cases

The earlier eight selected readiness cases passed three rounds, but equivalent
selection logic in `release-helpers.ts` still captured one fewer character in
this fresh run. The offline reattachment diagnostic can fail before selecting
a file, even with locator-based activation and an explicit dialog assertion.
Start with import-to-editor rebinding and dialog ownership; picture decoding
and quota handling have not yet been implicated by that failure.

Use thin shared test actors with observable preconditions and postconditions:
the intended selection, the correct book/pane, an open dialog, and a committed
save. If those conditions hold and the action still fails, retain a focused
application regression test and fix the lifecycle defect. Do not turn `roofs`
into `roof`, add fixed sleeps, or retry entire tests to conceal it. Playwright's
[actionability checks](https://playwright.dev/docs/actionability) differ by
action, and [retrying assertions](https://playwright.dev/docs/test-assertions)
wait for observable state; neither guarantees the application's import or
selection workflow has finished.

### 4. Reports can still look healthy while behavioral gates fail

The previous combined coverage gate passed at 95.25% overall lines while the
Chromium profile had nine failed cases. That percentage is a coverage result,
not a successful validation result.

Profile directories now protect coverage inputs, but there is no complete-run
manifest tying inputs to successful expected cases and the same source tree.
Release/offline JSON reports still share a root filename. `record-evidence.mjs`
has a hardcoded baseline, no required-case population check, and collects
`measurements-` attachments rather than the newer `release-measurements-`
performance attachments. These are concrete reasons to prioritize original
option 4 before trusting published evidence.

### 5. Coverage duplication is large, but merge time is not the main bottleneck

The retained coverage profile contains 238 JSON files totaling **440.4 MiB**.
They contain 33,702 source entries: **399.0 MiB** of source text but only
**2.08 MiB** of distinct source versions when keyed by path and content hash.
There is substantial potential to reduce duplicated artifact storage.

However, the measured merge took **18.06 seconds** out of **37.79 minutes** for
the prior serial validation stages: about **0.8%**. That is an upper bound on
the end-to-end saving from eliminating the merge entirely, not an estimate of
deduplication's actual saving. Collection overhead is separate and was not
isolated here. Processing currently reads one coverage file at a time, so file
size is not evidence that all 440 MiB are simultaneously resident in memory.
Caching all remapping structures could increase peak memory; measure it first.

The everyday profile still contains **444 of 485 cases (91.5%)**. Those cases
accounted for about **72% of summed development-case durations** in the prior
matrix. That is a classification of the previous run, including Chromium
coverage and failures, not a new benchmark of the uninstrumented everyday
command. Profile separation helps, but it is not a fast smoke-test workflow.

## Suggested next improvements

IDs A–E are new priorities. Original options 1 and 2 are implemented; original
option 4 corresponds to C, and original option 3 corresponds to E.

Likelihood scores are estimates: **5 = very likely, 1 = unlikely**. Speed means
useful local feedback unless noted. Failure reduction means fewer false,
timing-related, or infrastructure failures; genuine defects must remain red.

| Priority | Improvement                                                                                                         |                  Speed | Failure reduction | Effort       |
| -------- | ------------------------------------------------------------------------------------------------------------------- | ---------------------: | ----------------: | ------------ |
| A        | Align corruption fixtures and legacy-recovery assertions with the current model; keep preservation checks           |                    2/5 |               5/5 | Small–medium |
| B        | Consolidate selection/dialog test actors and resolve the underlying import/editor lifecycle races                   |                    3/5 |               4/5 | Medium       |
| C        | Add one serial validation entry point with complete, successful, source-matched evidence and resource diagnostics   |                    2/5 |               3/5 | Medium       |
| D        | Add a small critical smoke gate and clear changed-feature/single-browser commands; retain the complete release gate |                    5/5 |               2/5 | Small        |
| E        | Deduplicate coverage source storage and profile repeated remapping                                                  | 2/5 for the whole gate |               1/5 | Medium       |

C has an additional **5/5 likelihood of improving evidence trustworthiness**.
It should record expected case identities, stage results, source/configuration
digests including working-tree changes, and distinct run directories. Reject
partial, failed, stale, or mixed inputs before reporting release success.
Capture owned-process memory, available/committed system memory, test identity,
and exit/crash details. Use a configurable headroom check before starting heavy
phases; never label an unrun phase as passed or kill unrelated user processes.
Monitoring identifies exhaustion; it is not itself a memory-leak fix.

For D, build the smoke gate from existing real save/reopen, stale-write,
recovery, and small-PDF journeys. Set and measure a short feedback target. It
does not replace the full browser, stress, offline, or coverage gates, and
skipping work must not be counted as eliminating a failure.

For E, keep source versions distinct by hash, retain per-test execution ranges,
and prove unchanged statement/function/branch coverage and thresholds. Its
strongest demonstrated payoff is artifact size. Keep the existing worker limits,
file isolation, and one-worker fallback; increasing heaps or concurrency is not
supported by this evidence.

Recommended sequence: **A, B, then a clean complete matrix; C next; D for local
iteration speed; E when artifact size or measured remapping cost warrants it.**
Fresh measurements and probe outcomes are saved in
[test-suite-reassessment.json](../evidence/test-suite-reassessment.json).

Implementation follow-up: recommendation D's smoke gate is now available as
`npm run test:smoke`. See [its verification report](smoke-gate.md). The other
recommendations and unresolved behavioral failures remain separate work.
