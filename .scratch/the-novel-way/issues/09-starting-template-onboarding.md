# 09: Create a book from a starting template

**What to build:** Start a single book through guided onboarding with editable metadata, a chosen chapter structure, private guidance, and an optional writing goal.

**Blocked by:** 08: Keep private chapter notes.

**Status:** ready-for-agent

- [ ] Collect book title and optional author name, show template previews, and allow subsequent metadata editing.
- [ ] Blank beginning creates exactly one chapter; light chapter outline creates six; guided three-act outline creates nine across three one-level act groups.
- [ ] Use original editable guidance in chapter notes; all starter manuscript text remains empty and word counts begin at zero.
- [ ] Offer an optional goal suggesting 50,000 words over 30 days with editable target/start/end dates and validated inputs; skipping it retains normal writing and activity tracking.
- [ ] Commit book, chapters, groups, guidance, and optional goal atomically; interrupted or repeated submission never creates duplicate or partial books.
- [ ] Explain local browser storage and backup expectations; use The Novel Way wording, centralized design tokens, accessible controls, and loose visual reference guidance.
- [ ] Test each template, optional/no-goal states, invalid dates/targets, failed creation and resumed onboarding. Expose restore/import alternatives as those capabilities become available, and route existing-book replacement through its dedicated safety workflow.
- [ ] Run the formatter, lint, TypeScript checks, relevant automated tests and applicable browser journeys, and the production build; meet the project's coverage standards and update affected documentation. Extend available backup, JSON transfer, recovery, and offline checks for any newly persisted data or assets.
