# 04 — Marker styles and automatic ordering

**What to build:** Choose numbered superscripts or symbols for the active book and have the editor keep the labels in reading order as the manuscript changes.

**Blocked by:** 02 — Inline footnotes

**Status:** ready-for-agent

- [ ] Default to numbered superscripts, including multi-digit numbers. Offer a keyboard-accessible switch to symbols in the order *, †, ‡, §. Continue with doubled symbols, then triples and so on to avoid ambiguous repeats.
- [ ] Restart the sequence in each chapter. Derive labels from current positions for every inline marker, independent of its target. Insertion, removal, movement, undo and redo immediately update labels.
- [ ] Switching styles preserves targets, prose, formatting, private note attachments and writing progress. Give markers accessible names that distinguish occurrences without relying on symbol pronunciation.
- [ ] Remember the choice offline and preserve it in restore points, book backups and book transfers. Earlier books use numbered superscripts.
- [ ] Test both styles across chapter boundaries, symbol overflow, double-digit numbering, edits and persistence. Verify keyboard switching and target identity in the editor.
