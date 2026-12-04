# Ticket 04 implementation review

Reviewed against `b7d2d46d3bf44527a71a9502d488e264a5a80fdb` on December 3, 2026. Scope: [write, save, and reopen a first chapter](../../.scratch/the-novel-way/issues/04-write-save-reopen-chapter.md). Standards and spec reviews ran independently using the code-review skill.

## Standards

- **High — malformed persisted timestamps bypass recovery.** The activity refinement formatted timestamps after ISO validation had failed, causing `openWritingBook` to throw instead of preserving recovery access. This violated AGENTS.md sections 4, 6, and 9. **Resolved:** validate each instant before formatting it. A failing-then-passing regression checks that malformed activity returns the original raw payload in recovery mode.
- **Medium — validation and persistence inspect different snapshots.** Save admission cloned the incoming book, but transaction checks used the caller's mutable argument. Mutation while the transaction waited could approve different data from what was persisted, violating AGENTS.md sections 4 and 8. **Resolved:** all checks use the admitted snapshot. Both browsers reproduced the data-integrity failure before the fix; the regression now checks rejection and unchanged committed content.

No additional baseline-smell findings. The standards reviewer confirmed both fixes without further findings.

## Spec

- **P1 — malformed timestamps prevent recovery downloads.** The requirement that unsupported stored content remain recoverable was incomplete for malformed activity timestamps. **Resolved** by the validation guard and regression above.
- **P2 — numeric keycap emoji inflate word counts.** The Unicode word-count requirement was incomplete for numeric keycap sequences, which matched numerals with combining marks. **Resolved:** exclude complete keycap emoji sequences before token counting. A failing-then-passing test distinguishes `1️⃣ 2⃣` from ordinary `2026 42` numerals.

No scope creep found. The spec reviewer confirmed both fixes without further findings.

Standards: 2 findings, 0 unresolved; worst original issue was malformed activity blocking recovery. Spec: 2 findings, 0 unresolved; worst original issue was the same recovery gap.

## Verification

- Formatting, ESLint, public feature boundaries/runtime cycle checks, and strict TypeScript passed.
- Unit suite: 25 tests passed across 6 files.
- Full browser suite: 75 checks passed in Chromium and Firefox, including real browser-process restart with a persistent profile, rollback, stale revisions, idempotent retry, failed-save recovery download/retry, unsupported stored content, editor fidelity, print stress, and staged restoration.
- Combined coverage gates passed: 94.72% overall lines; critical manuscript/book/persistence 97.02% lines, 97.67% functions, 90.42% branches. Word counter: 100% lines, functions and branches. Save session: 100% lines/functions.
- Production build passed. Two consecutive builds produced identical SHA-256 hashes for every output file. The existing large experiment-bundle warning remains.
- Production loaded-offline checks passed in both browsers: writing, atomic save, recovery download, PDF generation/reading and fixture storage. Offline startup remains ticket 07. The offline harness now refuses to reuse a development server and asserts that Vite's development client is absent.

An earlier browser run was interrupted by development hot reload while review fixes were being applied. The final 75-check run held source files unchanged and passed. An initial offline attempt reused a leftover development server; it was stopped and the production offline checks were rerun successfully. No failed assertion was weakened or skipped.

## Scope and data continuity

The writing app is at `/writing.html`; the original experiments remain at `/`. The new database does not replace or migrate fixture databases. The first writing surface supports plain paragraphs and preserves unsupported content in recovery mode. Downloads preserve the latest buffer, but recovery import, full backup/JSON transfer, rich-text editing, navigation/tab ownership protection and offline startup remain their separate tickets. No new dependencies were added.
