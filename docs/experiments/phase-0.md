# Phase-0 experiments: tickets 01–03

Scope: the three approved technical-risk experiments, based on commit `720b6fc`. The runnable harness contains only fixture data. It is not the production writing application. The decisions below follow executable tests rather than assuming the proposed libraries work.

## Editor fidelity

The public seam accepts an unknown canonical document and notes, returns either an editable session or preserved read-only input, and exports canonical content and notes after real editor transactions. Fixtures cover paragraphs, headings, bold/italic, quotations, scene breaks, pictures, placeholders, empty blocks, Unicode, detached notes, and stable identities.

Unit and real-browser checks exercise insertion, partial/total passage deletion, splitting, merging, picture removal, and undo/redo. Notes retain their bodies and prior context when detached. Unsupported document versions, node/mark kinds, duplicate identities, malformed data, and invalid note references remain recoverable rather than being coerced into empty content. ProseMirror's text runs and mark order are normalized; exact text and semantic formatting are the invariants, not arbitrary inline segmentation. Offsets are UTF-16 code-unit positions, matching the editor; a production import boundary must use the same convention.

A browser regression caught a native Home-key caret move before the editor state observed it. An explicit textblock-start binding synchronizes the state before subsequent typing. The editor-independent schema and adapter are accepted; the complete production editor, paste sanitization, richer schema, and autosave are not claimed complete.

## Shared pagination

React PDF generates inside a dedicated worker. Fonts and pictures are bundled locally. PDF.js reads the produced artifact, verifies chapter destinations/ranges, extracts text, and supplies the same bytes to a viewer with text and annotation layers. Contents generation uses a bounded convergence loop. The demonstration can download the exact artifact, and the browser test compares downloaded and viewer bytes.

The deterministic fixture generator produces the requested count of body words, plus reader-facing titles, mixed-script headings, captions, and front matter. It includes long chapter titles, a tall picture, a long caption, and an empty chapter. A separate 40-chapter fixture forces multi-page contents. The larger fixtures include many naturally wrapped pages; a main-thread timer continues during generation.

| Fixture body words | Pages | PDF bytes | Contents passes |
| ------------------ | ----- | --------- | --------------- |
| 50,000             | 164   | 237,893   | 2               |
| 150,000            | 475   | 666,870   | 2               |

The first large-fixture runs failed with `unsupported number: -1.6248720054324874e+21` in both browsers. A single long chapter reproduced it. Bounding the fixed footer removed the overflow, consistent with [React PDF issue #3416](https://github.com/diegomura/react-pdf/issues/3416). Visual inspection then exposed overlapping wrapped titles and missing footer numbers. A diagnostic renderer layout showed inherited numeric line heights multiplying on each pagination pass; the footer text eventually had no lines and zero height. The final footer has a bounded 24-point container and recreates its text with explicit typography on each pass. A regression extracts and checks the numeral on every page. Titles and headings specify their own line spacing. No dependency files are patched.

A boundary-paragraph test checks that all 415 words survive pagination, each fragment has at least two lines, and glyph bounds remain inside the print margins. Representative title, contents, prose, and tall-picture pages are inspected visually. These fixtures validate the observed layout, not every future font or layout preference.

Limits are explicit:

- PDF tagging is absent; no PDF/UA or screen-reader conformance is claimed. Text selection and keyboard links alone are not sufficient.
- The tested font bundle covers Latin, Greek, and Cyrillic. Unsupported glyphs, including the seedling emoji fixture, reject printing with the code point identified.
- Font sources are static WOFF files, consistent with the renderer's [font support](https://react-pdf.org/fonts). The SIL OFL license ships with the application assets.
- The memory metric, where available, is Chromium's coarse main-thread JavaScript heap estimate. It excludes renderer/PDF worker heaps and native browser memory; Firefox reports no corresponding value. It cannot prove absence of process-wide leaks.
- Cancellation terminates the renderer worker; PDF inspection closes its loading task and worker. Repeated generation/cancellation remains covered. No uncommitted writing or production PDF cache exists in this harness.
- The experiment bundle deliberately inlines workers/fonts to make its loaded-page offline gate deterministic. Its multi-megabyte build is not a production bundle-size target.
- Offline generation is verified after initial load. Offline startup and application-update coordination belong to later tickets.

## Transactional storage

The repository seam creates/reads snapshots, performs expected-revision saves, stages restoration, and atomically activates a candidate. Real Dexie/IndexedDB transactions cover separate records for dataset metadata, content, notes, activity, assets, and the active pointer. Tests reopen the repository through its public interface, rather than reading private tables or replacing IndexedDB with a mock.

The tests cover failed writes after partial record updates, competing tabs, stale restore activation after newer edits, interruption after staging, failures immediately before/after pointer handoff, retained original datasets, and insufficient admitted capacity. Original assets and incoming candidates remain available after failures. A successful promise resolves after the transaction completes.

Quota evidence has two distinct meanings:

- Both browsers receive an injected `QuotaExceededError` inside a real write transaction and must roll back all changes. A separate deterministic capacity check rejects an oversized incoming snapshot before staging; it is a per-snapshot admission budget, not an estimate of actual free disk space.
- Chromium also runs with a verified native origin-quota override established **before the first database write**. A larger real Blob write is rejected and the active revision remains unchanged. The browser may surface this as `AbortError` rather than `QuotaExceededError`; callers must preserve the buffer on either. Applying the override only after an earlier write did not reliably constrain the already-admitted write budget in the initial probe.

Dexie is accepted for the production adapter boundary. The experiment schema is disposable, with one fixture chapter and arrays for related records. It is not the final indexed schema, editing-owner protocol, crash journal, migration system, or retention policy. Substantial migration and recovery work remains in the implementation plan.

## Reproduction and evidence

Use the verification commands in the root README. The lockfile is the authoritative evaluated dependency set. The source decisions use [ProseMirror's transaction model](https://prosemirror.net/docs/guide/), [Dexie transaction completion/abort semantics](<https://dexie.org/docs/Dexie/Dexie.transaction()>), and [PDF.js document inspection](https://mozilla.github.io/pdf.js/api/draft/module-pdfjsLib-PDFDocumentProxy.html).

Browser results and fixture measurements are recorded with the final verification run. Unit/browser coverage is combined for the editor and persistence adapters; the separate worker renderer is verified through actual generated artifacts rather than counted in main-thread coverage. Production coverage must grow with the remaining application.

The recorded run passes 15 unit tests and 63 browser cases. The critical editor/storage coverage gate reports 97.79% lines, 100% functions, and 89.08% branches. Chromium generated the 50,000/150,000-word fixtures in 4.92/13.25 seconds; Firefox took 6.98/20.57 seconds on this Windows machine. These are measured runs, not performance guarantees. Formatting, lint, TypeScript checking, and the production build also passed; the build retains its documented large-chunk warning.

The [post-commit review](../reviews/phase-0.md) found and resolved additional integrity defects. Empty structural boundaries no longer keep a fully deleted passage attached. Persisted dataset/pointer metadata and expected revisions are validated, and revision overflow is rejected. The worker checks PNG signatures, actual decoding, and dimensions before rendering because React PDF can otherwise warn and omit malformed pictures. All defects have regressions, including real IndexedDB corruption scenarios and mislabeled image bytes.

- [Browser cases, dependency/browser versions, and measurements](../evidence/phase-0-browser.json)
- [Production offline checks](../evidence/phase-0-offline.json)
- [Coverage report](../evidence/phase-0-coverage.json)
- Rendered pages: [title](../evidence/title-page.png), [contents](../evidence/contents-page.png), [chapter](../evidence/chapter-page.png), [picture and caption](../evidence/picture-page.png).
