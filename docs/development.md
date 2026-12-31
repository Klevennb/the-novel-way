# Developing The Novel Way

[Back to the README](../README.md) · [User guide](user-guide.md) ·
[Engineering standards](../AGENTS.md)

## Contents

- [Local setup](#local-setup)
- [Technology and structure](#technology-and-structure)
- [Word-count rules](#word-count-rules)
- [Testing and quality checks](#testing-and-quality-checks)
- [Offline development and deployment](#offline-development-and-deployment)
- [Sample demonstrations](#sample-demonstrations)
- [Contributing](#contributing)
- [Technical references](#technical-references)

## Local setup

Use Node.js 22.13 or newer, npm, and Chrome or Firefox. Dependency installation
requires internet access. From the repository root:

```sh
npm ci
npm run dev
```

Open the localhost URL printed by Vite. The bookshelf at `/` links to first setup
or to a specific novel. Writing, reader, print and progress URLs carry an
`entry` query parameter. Without a selection they return home. Use sample text while
exploring. Press **Ctrl+C** to stop the server.

To build and serve the production bundle locally:

```sh
npm run build
npm run preview
```

Output goes to `dist/`. The bundle includes inline workers and fonts and
currently produces a large-chunk warning. See the
[release verification](reviews/ticket-28.md) for measured performance and limits.

## Technology and structure

The app uses strict TypeScript and Vite, with ProseMirror behind a canonical
manuscript boundary, Dexie over IndexedDB for transactional storage, and React
PDF plus PDF.js for generation and viewing. Zod validates data at boundaries.
Vitest and Playwright cover domain behavior and real browser integrations.

| Location                   | Responsibility                                                                             |
| -------------------------- | ------------------------------------------------------------------------------------------ |
| `src/features/manuscript/` | Canonical content, editor conversion, commands, and note-anchor mapping                    |
| `src/features/book/`       | Writing model, validation, save session, and screen; separate storage experiment contracts |
| `src/features/print/`      | Print layout, print input, bundled fonts, worker generation, artifacts, and print page     |
| `src/platform/browser/`    | IndexedDB persistence, revision checks, and staged restore activation                      |
| `service/`                 | The optional beta reading sharing service: Worker, D1 migrations, code-issuing CLI, tests  |
| `experiments/`             | Runnable demonstrations and deterministic sample data                                      |
| `tests/unit/`              | Domain, application, and adapter tests                                                     |
| `tests/browser/`           | Authoring, reading, PDF, persistence, recovery, and offline browser checks                 |
| `docs/`                    | Architecture decisions, data-model documentation, measured evidence, and reviews           |

The architecture is a feature-based modular monolith. Manuscript content stays
independent of editor JSON and rendered HTML. One generated PDF supplies
fixed-page viewing, export bytes, and page counts. Transactions commit related
content and metadata together.

The writing screen uses DOM controls with injected application and file ports.
React-based presentation can consume the same session without changing business
rules. Read [ARCHITECTURE.md](../ARCHITECTURE.md) for dependency boundaries and
[AGENTS.md](../AGENTS.md) for engineering standards before changing code.

## Word-count rules

Algorithm v1 counts contiguous Unicode letters and numerals, including combining
marks. Internal apostrophes and hyphens join words; emoji and punctuation do not
count. Unspaced scripts count a contiguous sequence as one word, consistently
across browsers rather than depending on installed language dictionaries.

Only semantic manuscript text and picture captions count. Titles, notes,
descriptions, and other metadata do not.

## Testing and quality checks

Install test browsers once:

```sh
npx playwright install chromium firefox
```

For everyday feedback, run the relevant unit tests and focused browser checks.
Browser profiles separate ordinary behavior from coverage and expensive release
measurements:

| Command                         | Cases                                                                                                  | Instrumentation                            |
| ------------------------------- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------ |
| `npm run test:smoke`            | Four essential journeys in Chromium and Firefox (eight cases)                                          | Coverage forced off; traces off by default |
| `npm run test:browser`          | Everyday behavior in Chromium and Firefox; excludes `@release` and `@stress`                           | Coverage and traces off by default         |
| `npm run test:browser:coverage` | All non-stress Chromium cases, including release journeys and accessibility                            | V8 coverage on; traces off                 |
| `npm run test:browser:stress`   | PDF stress, large-book performance, and viewer memory in both browsers                                 | Coverage and traces off                    |
| `npm run test:browser:release`  | Complete Chromium/Firefox development matrix, including release and stress cases                       | Coverage and traces off by default         |
| `npm run test:offline`          | Production offline journeys in both browsers                                                           | Coverage and traces off                    |
| `npm run test:browser:check`    | Discovery only; verifies profile membership and every browser spec's inclusion in a required gate      | Does not launch browsers                   |
| `npm run pilot`                 | The beta reading pilot harness against a local Miniflare Worker, or a deployment if `PILOT_URL` is set | No browsers; see the pilot experiment      |
| `npm run test:service`          | The sharing service under Miniflare, including the app's access rules against it                       | No browsers; codes issued by the real CLI  |

Browser runs other than `test:offline` also start a local sharing service on
port 8788 and a second dev server on port 4174 built with its address. Only
`sharing-access.spec.ts`, `sharing-rounds.spec.ts`,
`sharing-personal-links.spec.ts`, `sharing-schedule.spec.ts`,
`sharing-general-links.spec.ts` and `sharing-access-requests.spec.ts` use them.
Every other journey uses the app on port 4173, which has no service. The
service keeps D1 and KV state in `.wrangler/sharing-e2e`, which persists
between runs; migrations are applied each time it starts.

Tests run the service from `service/tests/clock-worker.ts`, which adds
`PUT /__test/clock`. Send `{"now": "<ISO time>"}` to stop the service's
clock at that time, or `{"now": null}` to let it run on real time. Browser
journeys run one at a time against the shared service, so a spec that
stops the clock resets it before and after each test. `npm run sharing:dev`
serves the real entry point, which has no clock route.

### The sharing service locally

`npm run sharing:dev` migrates and serves the service on port 8788, with its
state in `.wrangler/sharing-dev`. To try it, start the app with
`VITE_SHARING_SERVICE_URL=http://127.0.0.1:8788/ npm run dev -- --port 4174`.
Then issue a code with
`npm run sharing:codes -- --local --persist-to .wrangler/sharing-dev`. Each
code is printed once and only its hash is stored. With `--remote`, codes go to
a deployed database, once `service/wrangler.jsonc` names one. See
[ADR 0045](adr/0045-author-access-and-recovery.md).

Run `npm run test:smoke` for an early check of creating/saving Unicode prose,
reopening in a fresh context, surviving a real browser restart, retaining and
recovering a failed save, and generating a small PDF. It reuses existing tests
and stops on the first failure. Discovery verifies all four required journeys
in both browsers before launch, then the gate verifies eight actual passes.
Skipped cases, expected failures, passes obtained by retrying, and missing or
partial reports cannot satisfy the gate. A previous result is removed before
discovery, so it cannot stand in for a failed current run.

The browser run has a two-minute global timeout, preceded by a discovery check
limited to 30 seconds. Use the unfiltered command as the gate; use
`test:browser` for focused or single-browser diagnostics. Filtering away a
required smoke case is rejected. Smoke results live in `test-results/smoke`.
Passing smoke does not replace any of the release checks below.
The [smoke verification report](reviews/smoke-gate.md) records the selected
journeys, repeated timings, and failure-path checks.

For complete verification, run the smoke gate before the longer checks. Its
eight cases deliberately run again within the full matrix; the remaining
browser profile commands avoid additional duplication:

```sh
npm run test:smoke
npm run format:check
npm run lint
npm run typecheck
npm run test:browser:check
npm run test:coverage
npm run test:browser:coverage
npm run coverage:merge
node scripts/browser-tests.mjs --profile=release --project=firefox --grep-invert=@stress
npm run test:browser:stress
npm run build
npm run test:offline
```

The coverage profile runs all non-stress Chromium cases. The filtered release
command adds the matching Firefox cases, and the stress profile runs the
remaining cases in both browsers. For a single complete behavioral report,
use `npm run test:browser:release`; coverage and production offline checks are
still separate gates.

Artifacts live under `test-results/behavior`, `coverage`, `stress`, `release`,
and `offline`, respectively. `coverage:merge` reads only `test-results/coverage`
and writes to `coverage/combined/`. Later behavior, stress, or offline runs
preserve those coverage inputs. A focused coverage run replaces the coverage
profile's inputs, so use the complete coverage command before merging a release
report. Release and offline JSON reports retain the existing
`test-results/results.json` location for evidence recording; other profiles
keep `results.json` inside their own output directory.

The coverage gate requires 90% line/function coverage and 80% branch coverage for
critical manuscript, book, and persistence code, plus 80% overall line coverage.
It combines unit coverage for pure writing rules and the session, Chromium
coverage for browser-exercised adapters, and unit coverage for remaining files,
avoiding duplicate instrumentation. Lint also checks public feature imports,
domain/platform boundaries, and runtime dependency cycles.

Firefox runs the same behavioral checks but does not provide Playwright's V8
coverage data. Worker rendering is verified through real PDF artifacts and
browser journeys and is excluded from main-thread coverage. Chromium exercises
native origin-quota failures; both browsers test injected transaction failures
and capacity rejection. PDF stress tests allow up to five minutes; the release
performance journeys allow up to fifteen minutes.

For focused development:

```sh
npm test -- tests/unit/editor-anchors.test.ts
npm run test:browser -- tests/browser/storage-restore.spec.ts
npm run format
```

In Windows PowerShell, use `npm.cmd` when forwarding flags. For example:

```powershell
npm.cmd run test:browser -- tests/browser/writing.spec.ts --project=chromium
npm.cmd run test:browser -- tests/browser/writing.spec.ts --project=chromium --trace=on
```

The second command explicitly records a diagnostic trace. The wrapper forwards
Playwright filters and trace options. Setting `BROWSER_COVERAGE=0` now disables
collection even for the coverage profile. Stress and offline profiles always
disable collection, and `@stress` tests never collect fixture coverage even in
a release run with inherited coverage enabled.

The Vite server started by Playwright disables file watching and hot reload
so a source edit cannot reload a page during a save or replacement. Restart
the test run after editing source. If you reuse an existing development
server, its normal live reload behavior still applies.

Vitest runs at most two test workers, and coverage processing is separately
limited to two concurrent tasks to bound memory use on laptops. Test files
retain their normal isolation. If memory is tight, use one worker. In Windows
PowerShell, invoke `npm.cmd` so the npm PowerShell wrapper does not consume the
Vitest flags:

```powershell
npm.cmd test -- --maxWorkers=1
npm.cmd run test:coverage -- --maxWorkers=1 --coverage.processingConcurrency=1
```

On other platforms, use `npm` in place of `npm.cmd`.

### Release checks and evidence

Release checks are retained in `test:browser:release`. Journeys and accessibility
cases use the `@release` tag, while large-fixture and memory measurements use
`@stress`. These are native [Playwright tags](https://playwright.dev/docs/test-annotations#tag-tests);
no test assertions, fixture sizes, or timeouts change between profiles.

- `release-journey.spec.ts` takes every starting template through authoring
  features, both reading modes, progress, backup, JSON transfer to the other
  browser, and book replacement.
- `release-accessibility.spec.ts` audits each page at 360, 390, 768, 1024, and
  1440 CSS pixels for overflow, 24-pixel targets, text contrast, focus indicators,
  doubled text size, and reduced motion.
- `release-performance.spec.ts` stores 50,000-word illustrated and 150,000-word
  books, then measures opening, typing while another tab paginates, backup size,
  and viewer memory against recorded budgets. Measurements are attached to the
  Playwright report.
- `bookshelf-performance.spec.ts` imports 100 novels with 20 custom covers.
  It records listing and search latency, checks the displayed image sizes and
  checks that filtering the loaded shelf adds no manuscript or asset lookups.
  The [bookshelf release report](reviews/bookshelf-release.md) records the
  cross-browser results and the manual screen reader check.

Maintainers can refresh checked-in evidence immediately after a successful
`npm run test:browser:release` (the complete matrix, without filters):

```sh
node scripts/record-evidence.mjs
```

After a successful offline suite, use:

```sh
node scripts/record-evidence.mjs --offline
```

These commands update files under `docs/evidence/`.

### Formatting and line endings

Text files use UTF-8 and LF line endings. `.gitattributes` (`* text=auto eol=lf`)
overrides `core.autocrlf`, and `.editorconfig` sets editor defaults so formatting
checks behave consistently on Windows.

Older clones can retain CRLF working copies until those files are checked out
again. If formatting checks flag line endings, save affected files as UTF-8 with
LF endings and review the diff. Preserve local changes before refreshing a checkout.

## Offline development and deployment

Production builds prepare all bundled routes, fonts, dependencies, and worker
resources for offline reopening. Development mode does not install a service
worker. Follow the [user guide](user-guide.md#work-offline-and-install-updates)
to prepare and test offline use manually.

Every later feature must extend `tests/browser/offline*.spec.ts` for new routes,
assets, and persisted data, including applicable backup, transfer, and recovery
checks. The build manifest automatically includes all emitted files.

Deploy complete builds over HTTPS at the same origin and root path. Keep old
hashed assets available during deployment. Updates wait for existing tabs to
close, check stored-version compatibility, and never force a reload. Moving to
a different scheme, host, or port requires a full backup from the old origin and
checked restoration at the new one.

Serve every file at its exact path, including `.html`. Routes and offline
preparation fail if a host redirects `/setup.html` to `/setup`. The root
`wrangler.jsonc` hosts `dist/` on Cloudflare Workers this way. Deploy with:

```sh
npm run build
npx wrangler deploy
```

See the [app hosting decision](adr/0048-app-hosting.md).

See the [offline asset decision](adr/0006-versioned-offline-assets.md) and
[storage upgrade and cache compatibility decision](adr/0025-storage-upgrades-and-compatible-cache-updates.md)
for implementation requirements. Application asset caches and book storage have
separate responsibilities; updates must preserve writing.

## Sample demonstrations

The development page (`/experiments.html`) retains the original demonstrations with disposable sample
data. They are separate from the production bookshelf at `/`.

| Demonstration            | What it shows                                                                                                              |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| Editing and notes        | Semantic formatting, passage and picture attachments as content changes, undo, and redo                                    |
| Book-style PDF           | Local sample and large illustrated PDFs, page browsing, contents links, selectable text, and downloading the displayed PDF |
| Reliable browser storage | A disposable save-and-restore flow with an injected write failure; the temporary database is removed afterward             |

PDF experiments include 50,000- and 150,000-word sample books, long titles, empty
chapters, pictures, and Latin, Greek, and Cyrillic text. They use bundled fonts
and local fixture pictures, without a remote conversion service. Offline checks
cover writing, saving, and recovery downloads after loading; reopening offline
requires a prepared production build. Results and limitations are in the
[experiment report](experiments/phase-0.md).

## Contributing

Keep changes focused and add tests for meaningful behavior, especially content
preservation, document transformations, and persistence failures. Follow the
[engineering standards](../AGENTS.md) and [architecture](../ARCHITECTURE.md).

When reporting a problem, include browser/version, reproduction steps, expected
behavior, and relevant error messages. Use a minimal sample rather than private
manuscript content.

Work is tracked in [local Markdown tickets](../.scratch/the-novel-way/issues).
Before reading or publishing tickets, read the
[issue tracker instructions](agents/issue-tracker.md). Check ticket dependencies
and completion markers before starting. Follow the
[triage labels](agents/triage-labels.md) before assigning status, and the
[domain documentation instructions](agents/domain.md) before exploring code or
drafting tickets.

## Technical references

- [Product and implementation plan](implementation-plan.md)
- [Architecture](../ARCHITECTURE.md) and [data model/recovery design](data-model.md)
- [Domain glossary](../GLOSSARY.md)
- [Manual recovery checklist](recovery-checklist.md)
- [Editor-independent manuscript decision](adr/0001-editor-independent-manuscript.md)
- [Shared PDF artifact decision](adr/0002-shared-pdf-artifact.md)
- [Print layout and PDF artifact decision](adr/0016-print-layout-and-pdf-artifacts.md)
- [Optional front matter decision](adr/0017-optional-front-matter.md)
- [Shared frozen session snapshots decision](adr/0026-shared-frozen-session-snapshots.md)
- [Experiment results and known limits](experiments/phase-0.md)
- [Beta reading pilot experiment](experiments/beta-pilot.md) and its [decision](adr/0044-free-tier-pilot.md)
- [Author access and book recovery](adr/0045-author-access-and-recovery.md) for the sharing service
- [Publishing and closing rounds](adr/0046-publish-and-close-rounds.md)
- [Reading through a personal link](adr/0047-personal-links.md)
- [Hosting the app at exact file paths](adr/0048-app-hosting.md)
- [Closing dates and reopening rounds](adr/0049-round-deadlines.md)
- [General links and browser identities](adr/0050-general-links.md)
- [Manual approval of access requests](adr/0051-access-requests.md)
- [Implementation review and resolved findings](reviews/phase-0.md)
- [Release verification: evidence, measured limits, and findings](reviews/ticket-28.md)
