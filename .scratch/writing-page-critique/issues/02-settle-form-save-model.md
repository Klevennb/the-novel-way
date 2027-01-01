# 02 — Settle one save model for page forms

**What to build:** Book details, Writing goal and Organize chapters wait for a button while the chapter text autosaves, and the save bar says "Saved" while a form is still pending. Decide one model, then make pending changes visible and discardable. (F14, F15, F16)

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**Completed:** 2027-01-01

- [x] Either autosave valid form values, or show pending forms in the save bar by name. Record the choice in an ADR.
- [x] Compare a form's values with what is stored, so retyping the original value clears the pending state.
- [x] Offer Discard for any form that can be pending.
- [x] When a pending form blocks a chapter move, name that form and link to it instead of blaming chapter text and notes.
- [x] Browser tests cover a pending form shown in the status, Discard, retyping the original value, and the blocking message.

## Comments

Needs a decision before work starts: autosave forms or keep explicit submits. Autosave removes a state; explicit submits keep the current undo behavior simpler. Either way the leave-page guard from ADR 0052 must still protect pending values.

2027-01-01 (maintainer): **Decided: autosave the forms.** Book details, Writing goal and chapter settings save themselves like the chapter text.

2027-01-01 (agent): Implemented on `feat/autosave-page-forms` (ADR 0063).
Valid entries in Book details, Writing goal and chapter details save as
typed, compared with the stored book by `book/form-drafts.ts`, so retyping the
original is no change. Invalid entries wait in the form with the problem
named and a Discard button. The save bar shows Unsaved, names each waiting
form and has a Go to button. A waiting goal no longer blocks chapter moves.
Waiting chapter details do, with a message naming the problem, and each other
blocker has its own message. Saving the same goal again used to recalculate
the daily target; that is now the Recalculate daily target button.
