# 02 — Settle one save model for page forms

**What to build:** Book details, Writing goal and Organize chapters wait for a button while the chapter text autosaves, and the save bar says "Saved" while a form is still pending. Decide one model, then make pending changes visible and discardable. (F14, F15, F16)

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Either autosave valid form values, or show pending forms in the save bar by name. Record the choice in an ADR.
- [ ] Compare a form's values with what is stored, so retyping the original value clears the pending state.
- [ ] Offer Discard for any form that can be pending.
- [ ] When a pending form blocks a chapter move, name that form and link to it instead of blaming chapter text and notes.
- [ ] Browser tests cover a pending form shown in the status, Discard, retyping the original value, and the blocking message.

## Comments

Needs a decision before work starts: autosave forms or keep explicit submits. Autosave removes a state; explicit submits keep the current undo behavior simpler. Either way the leave-page guard from ADR 0052 must still protect pending values.

2027-01-01 (maintainer): **Decided: autosave the forms.** Book details, Writing goal and chapter settings save themselves like the chapter text.
