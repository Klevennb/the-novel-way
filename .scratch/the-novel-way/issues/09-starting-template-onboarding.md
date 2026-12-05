# 09: Create a book from a starting template

**What to build:** Start a single book through guided onboarding with editable metadata, a chosen chapter structure, private guidance, and an optional writing goal.

**Blocked by:** 08: Keep private chapter notes.

**Status:** ready-for-agent

**Completed:** 2026-12-04

- [x] Collect book title and optional author name, show template previews, and allow subsequent metadata editing.
- [x] Blank beginning creates exactly one chapter; light chapter outline creates six; guided three-act outline creates nine across three one-level act groups.
- [x] Use original editable guidance in chapter notes; all starter manuscript text remains empty and word counts begin at zero.
- [x] Offer an optional goal suggesting 50,000 words over 30 days with editable target/start/end dates and validated inputs; skipping it retains normal writing and activity tracking.
- [x] Commit book, chapters, groups, guidance, and optional goal atomically; interrupted or repeated submission never creates duplicate or partial books.
- [x] Explain local browser storage and backup expectations; use The Novel Way wording, centralized design tokens, accessible controls, and loose visual reference guidance.
- [x] Test each template, optional/no-goal states, invalid dates/targets, failed creation and resumed onboarding. Expose restore/import alternatives as those capabilities become available, and route existing-book replacement through its dedicated safety workflow.
- [x] Run the formatter, lint, TypeScript checks, relevant automated tests and applicable browser journeys, and the production build; meet the project's coverage standards and update affected documentation. Extend available backup, JSON transfer, recovery, and offline checks for any newly persisted data or assets.

## Comments

Implemented book schema 3, guided onboarding with same-tab setup resumption,
three starting templates, private editable guidance, optional validated goals,
metadata editing and chapter selection. Creation is one fenced atomic snapshot;
existing books reopen directly and are never replaced by onboarding.

Legacy normalization, multi-chapter activity, full backups, cross-browser
restoration, rejected-command recovery and production offline preservation are
covered. Standards and spec reviews each found one P2 recovery issue; both were
fixed and independently confirmed. See `docs/reviews/ticket-09.md` for exact
verification results, coverage, the corrected Firefox test-readiness race and
remaining later-ticket scope. See ADR 0008 for schema and workflow decisions.
