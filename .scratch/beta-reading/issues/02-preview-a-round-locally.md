# 02 — Preview a round locally

**What to build:** Let an author name a beta reading round and inspect the exact reader-facing selection locally, before enabling sharing or uploading any content.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**Completed:** 2026-12-26

- [x] Open the same workflow from Share with beta readers in the Reader view and Beta Reading in book navigation. Bind it to the selected library entry. Show a useful empty state when there is nothing to share.
- [x] Select the whole manuscript, one chapter, a range or a combination. Remove duplicates and respect manuscript order. Keep explicit choices by chapter identity when the book changes. Include inserted chapters automatically only for whole-manuscript selection.
- [x] Preview only selected reader-facing text, formatting, pictures, captions, accessibility descriptions, footnotes and cited sources. Follow existing reader rules for omitted pictures and flag unavailable files. Keep private notes, placeholders, unused citations, brainstorming, goals, history, unselected chapters and their assets out of the prepared copy.
- [x] Show the private feedback and PDF-disabled defaults. Let the author revise or cancel the selection using the keyboard. No selection, preview or cancellation uploads data, claims editing control or changes book content.
- [x] Test the prepared copy for excluded data, including assets shared between chapters. Exercise both entry points offline, chapter insertion, reorder and removal, and two independent library entries with the same portable book identity.

## Comments

2026-12-26 (agent): Implemented on `feat/beta-02-preview-round`. See
[ADR 0043](../../../docs/adr/0043-local-round-preview.md). The draft round
lives only in the page: it is never stored, and reloading or cancelling
discards it. Private feedback and disabled PDFs are shown as fixed defaults;
the controls to change them belong to later tickets. Verified: 628 unit
tests, the full behavior browser profile in Chromium and Firefox (580 passed
on the first run; the 4 failures were fixed and rerun), 74 offline tests
against the production build, the release accessibility and journey
checks, typecheck, lint, the format check and the production build. The
coverage profile passed: 93.9% lines overall, 94.0% for critical
editor/persistence code and 87.2% for the beta-reading feature.
