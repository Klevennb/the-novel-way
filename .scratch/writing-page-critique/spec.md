# Writing page critique: follow-up work

**Status:** ready-for-agent
**Source:** design critique of December 30, 2026 (score 18 of 40)
**Findings:** [docs/reviews/writing-page-critique.md](../../docs/reviews/writing-page-critique.md)

## Problem and outcome

The critique recorded 60 findings (F1–F60) on the writing page. The 12
"Fix first" findings and eight polish findings were fixed in PR #48 (ADRs
0052, 0053 and 0054). These tickets cover the rest, grouped so each one
can ship on its own.

The outcome is a writing page that keeps the chapter at the center, tells
the author plainly what happened and what to do, and stays consistent with
DESIGN.md.

## Constraints

- Follow PRODUCT.md and DESIGN.md. Read
  `.claude/skills/impeccable/reference/craft-floor.md` before UI edits.
- Never trade away data integrity for layout: saving, recovery and the
  editing-control fences from ADRs 0004, 0052 and 0053 stay as they are.
- Writing place stays per-device UI state (ADR 0054).
- Each ticket adds browser tests in Chromium and Firefox for what it
  changes, and unit tests for any new rule.
- Tests that inject save failures use `tests/browser/storage-failure.ts`,
  because autosave saves on the next edit and retries on its own.
- Each finding ID in a ticket maps to the review doc, which has the
  original wording.

## Tickets

| # | Ticket | Findings | Status |
| --- | --- | --- | --- |
| 01 | Explain save failures in plain words | F13, F21, F22 | ready-for-agent |
| 02 | Settle one save model for page forms | F14, F15, F16 | ready-for-agent |
| 03 | Compare conflicting versions | F17 | ready-for-agent |
| 04 | Name backups after the book and remind beside the status | F19, F20 | ready-for-agent |
| 05 | Offer one way to back up a book | F18 | ready-for-agent |
| 06 | Make creating, moving and removing chapters safe | F21, F23–F26 | ready-for-agent |
| 07 | Make the chapter list usable | F27, F29 | ready-for-agent |
| 08 | Keep undo across chapter switches | F28 | ready-for-agent |
| 09 | Keep emphasis when pasting from word processors | F31 | ready-for-agent |
| 10 | Use the width of wide screens | F45 | ready-for-agent |
| 11 | Keep passage notes beside the text and marked | F32, F33 | ready-for-agent |
| 12 | Show tab control only when it matters | F35, F36 | ready-for-agent |
| 13 | Add a focus mode and a goal line | F30, F34 | ready-for-agent |
| 14 | Give planning its own page | F37 | ready-for-agent |
| 15 | Mark one main action per form and dialog | F42 | ready-for-agent |
| 16 | Group the toolbar and keep room below the typed line | F47, F48 | ready-for-agent |
| 17 | Finish the writing page polish | F46, F50–F58, F60 | ready-for-agent |
