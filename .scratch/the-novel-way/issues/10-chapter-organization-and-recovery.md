# 10: Organize and recover chapters

**What to build:** Manage the manuscript's chapter order and editorial state, and recover removed chapters with their authoring material intact.

**Blocked by:** 06: Download and restore a full book backup; 08: Keep private chapter notes.

**Status:** ready-for-agent

- [ ] Create, rename, reorder, and place chapters into optional single-level act groups; each chapter occurs exactly once in book order and retains its identity through every move.
- [ ] Provide keyboard move-up/down alternatives to dragging and meaningful empty-manuscript/group states.
- [ ] Allow Not started, Drafting, Revising, and Complete statuses in either direction, plus optional positive chapter word targets; reaching a target never changes editorial status automatically.
- [ ] Move removed chapters to recoverable trash with their notes, content, ordering context, and available media references; restoration preserves relationships without overwriting newer material.
- [ ] Commit structural changes and activity atomically: deleting/restoring a 2,000-word chapter records -2,000/+2,000 labeled structural adjustments; renaming/reordering contributes no growth.
- [ ] Preserve historical chapter identity and display context after deletion, and extend backup/restore to include chapter groups and trash.
- [ ] Verify ordering/group invariants, status/target rules, failed mutations, keyboard operations, and complete chapter delete/restore round trips in automated tests.
- [ ] Run the formatter, lint, TypeScript checks, relevant automated tests and applicable browser journeys, and the production build; meet the project's coverage standards and update affected documentation. Extend available backup, JSON transfer, recovery, and offline checks for any newly persisted data or assets.
