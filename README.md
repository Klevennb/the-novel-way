# The Novel Way

A local-first, single-book writing application in development. The current implementation is the **phase-0 experiment harness for tickets 01–03**, not a production writing app. It demonstrates editor fidelity, local PDF pagination, and transactional browser storage using disposable fixtures.

## Run the experiments

Use Node.js 22.13 or newer and npm. The lockfile pins the evaluated dependencies.

```sh
npm ci
npx playwright install chromium firefox
npm run dev
```

Open the printed localhost URL. The page provides an editable fixture with canonical content and note anchors, PDF generation/download with a selectable-text viewer, and an isolated storage demonstration. The storage demonstration removes its own fixture database afterward. It never opens a production book database.

## Verify

```sh
npm run format:check
npm run lint
npm run typecheck
npm run test:coverage
npm run test:browser
npm run coverage:merge
node scripts/record-evidence.mjs
npm run build
npm run test:offline
node scripts/record-evidence.mjs --offline
```

Run `coverage:merge` immediately after the browser suite: later browser runs replace `test-results`. It enforces 90% lines/functions and 80% branches for the critical editor/storage adapters. For files exercised in Chromium it uses browser coverage; other files retain unit coverage. This avoids double-counting incompatible statement/function boundaries between Vitest and browser V8. The report is in `coverage/combined`. Firefox executes the same behavioral tests; it does not expose Playwright's V8 coverage API. PDF worker code is checked through real PDF artifacts and browser journeys but is not included in the main-thread coverage measurement. The production implementation must extend coverage to its additional features.

Run one test file while developing:

```sh
npm test -- tests/unit/editor-anchors.test.ts
npm run test:browser -- tests/browser/storage-restore.spec.ts
```

The browser suite covers Chrome for Testing (the Playwright Chromium project) and Firefox. A separate Chromium-only test uses DevTools to enforce an origin quota; Firefox uses injected quota failures inside real IndexedDB transactions plus explicit capacity rejection. Large fixtures have a five-minute test timeout. The offline gate uses the production build and verifies bundled fonts, images, worker code, PDF rendering, and fixture storage after the page has loaded. Offline cold start is not implemented yet.

## Scope and decisions

- [Experiment report](docs/experiments/phase-0.md): evidence, limits, measured print results, and dependency decisions.
- [Architecture](ARCHITECTURE.md), [data model](docs/data-model.md), and [glossary](GLOSSARY.md).
- [Implementation plan](docs/implementation-plan.md) and [local tickets](.scratch/the-novel-way/issues).
- [Editor-independent document decision](docs/adr/0001-editor-independent-manuscript.md).
- [Shared PDF artifact decision](docs/adr/0002-shared-pdf-artifact.md).

The existing architecture remains the production target. These experiments deliberately omit onboarding, production autosave, backup archives, JSON transfer, media management, goals, and the other features in tickets 04–28. The small storage experiment is a contract probe, not the final database schema or migration implementation.

Bundled Noto Serif fonts use the SIL Open Font License; a copy is distributed at `public/fonts/OFL.txt`. No remote fonts, manuscript service, or conversion API is used.
