# Browser test profile implementation

Implemented on `analysis/test-suite-memory`; validation ran December 13–14, 2026. This follows option 2 from the [test suite analysis](test-suite-analysis.md).
Application code, persisted data formats, fixture sizes, coverage thresholds,
and test timeout budgets are unchanged.

## Available profiles

| Command                         |                        Selected cases | Default collection     |
| ------------------------------- | ------------------------------------: | ---------------------- |
| `npm run test:browser`          |   444 everyday Chromium/Firefox cases | No coverage or traces  |
| `npm run test:browser:coverage` |         238 non-stress Chromium cases | V8 coverage, no traces |
| `npm run test:browser:stress`   |           11 stress/performance cases | No coverage or traces  |
| `npm run test:browser:release`  |     All 485 development-browser cases | No coverage or traces  |
| `npm run test:offline`          |           42 production offline cases | No coverage or traces  |
| `npm run test:browser:check`    | Discovery and membership verification | No browser launch      |

The release and stress tags select existing tests; no cases were deleted or
skipped. Discovery verified that all 485 pre-change case titles and browser
assignments remain present, and every one of the 78 browser spec files belongs
to a required release or offline gate. The coverage, Firefox non-stress, and
stress commands together exercise the complete development matrix once.
The [development guide](../development.md#testing-and-quality-checks) documents
these commands and their order.

The wrapper accepts explicit profile arguments, preserves focused Playwright
filters and diagnostic trace flags, and honors `BROWSER_COVERAGE=0`. Stress and
offline profiles force coverage off. Stress-tagged cases also refuse automatic
fixture coverage in a release run with inherited coverage enabled. Browser
workers remain limited to one.

Artifacts are separated by profile. Coverage merging now reads only
`test-results/coverage`, so subsequent everyday, stress, or offline runs preserve
those inputs. Complete release and offline JSON reports retain the previous
root location for compatibility with evidence recording. Run manifests and
stronger evidence-publication checks remain separate proposed work.

## Test setup corrections

Removing trace overhead exposed timing assumptions in existing tests. The first
trace-free panel repro failed while the same journey passed with the original
traced configuration. The final corrections are confined to test setup:

- Board and mind-map helpers open a disclosure only while it is closed. They
  use locator-based keyboard actions and wait for the actual open state, which
  handles disclosure restoration and replacement during page updates.
- The passage-note restoration case verifies the intended selection before
  attaching the note.
- Desktop reader checks wait for layout to settle while retaining the same
  zero-overflow requirement.

No whole-test retries were added. The original content, keyboard, geometry,
reopening, and recovery assertions remain. Eight focused cases (six Chromium,
two Firefox) passed three consecutive rounds after these corrections: **24 of
24 executions passed**.

There are 23 new unit cases covering wrapper arguments, environment handling,
invalid profiles, and discovery omissions or overlap. They run in the normal
Vitest suite, which now discovers 443 tests across 56 files.

Final verification on December 14 passed repository-wide formatting, lint and
architecture checks, strict TypeScript checking, all 443 unit/application
tests, profile discovery, and the production build. The build retained its
existing large-chunk advisory. The stress output contained no browser-coverage
artifacts.

## Recorded full-matrix results

These results precede the final readiness corrections above. They are retained
as failures rather than presented as a successful full release run.

| Check                                | Result                                                                                 |
| ------------------------------------ | -------------------------------------------------------------------------------------- |
| Unit/application tests with coverage | 443 passed                                                                             |
| Chromium non-stress coverage profile | 229 passed, 9 failed                                                                   |
| Firefox non-stress release profile   | 233 passed, 3 failed                                                                   |
| Uninstrumented stress profile        | 11 passed                                                                              |
| Production offline profile           | 40 passed, 2 failed                                                                    |
| Combined coverage gate               | Passed: 95.25% overall lines; critical 94.40% lines, 94.09% functions, 89.49% branches |
| Production build                     | Passed with the existing large-chunk advisory                                          |

The full development matrix comprised 485 cases, and offline verification added 42. Subsequent focused checks verify the readiness corrections; the entire
matrix was not repeated after those test-only changes. No canonical release
evidence was regenerated from a failing run.

## Unresolved failures

The following assertions were left intact and require follow-up. Original-setting
comparisons used the baseline Playwright configuration from `1726b42`, with
tracing restored, the original coverage settings, and isolated artifact paths.
They used the same application and test bodies.

| Area                                  | Recorded failures                | Comparison with original settings                                                                                                     |
| ------------------------------------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Progress recovery state               | Chromium and Firefox             | Both reproduced: expected the recovery heading, received the existing book title                                                      |
| Release replacement history           | Three Chromium template journeys | Light outline reproduced; blank and three-act passed the comparison, indicating timing-sensitive behavior still needing investigation |
| Offline transfer picture reattachment | Chromium and Firefox             | Firefox reproduced waiting for the Add picture button; Chromium passed the comparison                                                 |

The suite is **not fully green**. These failures were neither removed from
required gates nor converted to passing results by retries or relaxed
expectations. A passing coverage percentage does not establish that the
behavioral matrix passed.

Machine-readable results are saved in
[browser-test-profiles.json](../evidence/browser-test-profiles.json). Raw logs,
failure screenshots, original-setting comparisons, and focused rechecks remain
in ignored `test-results/profile-validation/` and the profile artifact folders.
