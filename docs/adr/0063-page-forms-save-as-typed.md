# Page forms save as they are typed

Accepted January 1, 2027 for writing-page ticket 02 (critique F14, F15, F16).
The maintainer chose autosave over explicit submits.

The chapter text saved itself, but Book details and Writing goal waited for
their Save buttons. Chapter details applied when focus left a field
([ADR 0052](0052-save-recovery-on-the-writing-page.md)). So the save bar could say
"Saved" while a form still held changes. Retyping the original value still
counted as a change, and nothing could be discarded. A pending goal also
blocked chapter moves, with a message that blamed chapter text and notes.

## Decision

- **Valid entries save as they are typed.** Book details (title, author),
  the writing goal and the open chapter's details (title, status, word
  target) apply each valid change at once and queue it like a keystroke in
  the chapter text. The 300 ms autosave pause still turns a burst of typing
  into one save. The three Save buttons are gone.
- **Entries are compared with what is stored** (`book/form-drafts.ts`).
  Trimmed entries equal to the stored values are no change, so retyping the
  original clears a waiting form. Typed spacing stays in the field while it
  saves as the same value.
- **Only invalid entries wait:** an empty book or chapter title, a target
  that is not a whole number above zero, a missing date, or an end date
  before the start. The form names the problem and what is kept until then,
  and offers **Discard**. The save bar shows **Unsaved**, names every waiting
  form ("Book details and Writing goal not saved yet.") and has a
  **Go to …** button. The button leaves focus mode and puts focus in the
  form.
- **Removing a goal stays explicit.** Emptying the goal's fields is an
  invalid entry, never a removal. **Remove writing goal** removes it.
- **Recalculating the daily target is a button.** Saving the same goal again
  used to recalculate today's suggestion from the current manuscript.
  **Recalculate daily target** keeps that. Any change to the goal
  recalculates too, as saving did.
- **Only chapter details hold chapter changes.** Book details and the goal
  have no bearing on chapter order, so a waiting goal no longer blocks a
  move. Chapter details that cannot save block chapter changes, and the
  message names the problem. The other blockers each have their own message:
  failed chapter text, a picture or footnote being added, or a note that
  could not be saved. The chapter list uses the same message.
- The leave-page guard and recovery copies cover waiting forms as before. An
  empty chapter title still holds no text, so switching chapters drops it.

## Consequences

- There is no way to type a run of changes and then abandon them all.
  Each valid change is saved on its own. Undo covers the chapter text, not
  the page forms.
- The goal's baseline is taken when the goal last changed, so the daily
  suggestion follows the words at that moment, as before.
- Forms that save as typed have no main action, so the One Solid Action Rule
  applies to the other forms and dialogs. `tests/browser/main-actions.spec.ts`
  checks that these three have none.
- `tests/unit/form-drafts.test.ts` covers comparison and validation.
  `tests/browser/form-autosave.spec.ts` covers saving as typed across a
  reload, a waiting form named in the save bar, retyping the stored value,
  Discard, reaching a waiting form from focus mode, and the blocking message.
