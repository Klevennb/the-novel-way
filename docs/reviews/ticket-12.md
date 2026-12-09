# Ticket 12 review

Reviewed December 9, 2026 against `bc2116a`. Originating spec:
`.scratch/the-novel-way/issues/12-passage-note-attachments.md`. Decision:
[ADR 0011](../adr/0011-passage-note-attachments.md).

## Defects found and fixed during implementation

**P1 - Undo dropped or reverted later notes.** The experiment adapter stored
anchors in one document attribute. Undoing an edit restored the whole array,
dropping a note created after that edit or reverting a later reattachment.
Adapter-only placement stamps now distinguish restored anchors from later
placements; later ones are mapped through the undo. Regression tests:
`tests/unit/passage-anchors.test.ts` (later placement, reattachment then undo,
removal then undo) and the browser journey's undo-after-reattach step.

**P1 - Placement was overwritten.** An attribute-only transaction counts as a
document change, so the mapping step replaced each new placement with the
pre-placement anchors. Placements are now marked and skipped by the mapper.

**P2 - Invalid placements failed later.** `placeNotes` accepted unresolvable
anchors that threw only during a later undo. Placements are validated first.

**P2 - Navigation did nothing in read-only tabs.** ProseMirror does not draw
selections in non-editable views, so _Go to passage_ silently failed after
reopening without editing control. The adapter sets the DOM selection itself.

**P3 - Misleading confirmations.** "Note attached" stayed visible after the
note detached, and a reattachment racing loss of editing control could report
success. Messages are tied to the note and attachment state they describe, and
the session reports whether reattachment applied.

**P3 - Schema 5 preferences.** Normalizing schema 5 to 6 would have reset
writing preferences to defaults; it now carries them forward (tested).

## Deliberate behavior changes to earlier tests

Experiment editor tests (`editor-anchors`, `editor-boundaries`, browser
`editor.spec`) asserted that excerpts never change. Mapping now refreshes
excerpt and context, so a shortened passage reports `"wor"` and a split one
`"wo\nrld"`. Undo still restores fixtures exactly. Assertions that expected
schema 5 after normalization now expect schema 6.

## Standards

- AGENTS.md §3: `writing-session.ts` (≈385 lines) and `writing-view.ts`
  (≈400) were already over the 300-line soft limit (ticket 11 review); this
  ticket adds thin guards that delegate to pure note functions. Extracting
  note commands from the session is the natural next split. New modules stay
  between 60 and 155 lines; `manuscript/session.ts` is ≈315.
- `stampedNotes` asserts the type of an adapter-owned attribute; exported
  anchors are revalidated by `trackedAnchorsSchema` and the book schema.
- No new dependency, database version or destructive migration.

## Limitations

- Passage highlighting in the editor is not drawn; _Go to passage_ selects
  the text instead.
- Plain-text `edit(text)` (tests and legacy API) does not map anchors; it
  keeps an attachment only when the same text remains at the same position,
  and otherwise detaches it.
- Picture anchors are ticket 13; JSON transfer is ticket 15.

## Executed validation

All checks below ran in one uninterrupted pass on the final source. The only
change afterwards was Prettier reformatting these two Markdown files, after
which `format:check` passed.

- ESLint with boundary/cycle checks, strict TypeScript, 96 unit tests and
  the production build passed (the existing large-chunk warning remains).
- All 186 development browser checks passed in Chromium and Firefox,
  including the new passage journeys and the extended cross-browser backup
  journey. Combined coverage: 94.48% lines, 89.72% branches overall;
  critical code 95.29% lines, 96.8% functions, 90.38% branches.
- All 20 production offline checks passed, including a passage note restored
  from an offline backup.
- An earlier full run, with source files edited mid-run, had five
  timing/module-reload failures in tabs/navigation/organization specs. They
  passed when rerun on stable source and in the final pass.
