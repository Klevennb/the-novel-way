# 17 — Finish the writing page polish

**What to build:** Close the remaining small findings. (F46, F50, F51, F52, F53, F54, F55, F56, F57, F58, F60)

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**Completed:** 2027-01-01

- [x] Book details starts closed and remembers the choice (F46).
- [x] Hide the empty Pictures panel, picture-note and undo-note buttons, and legacy recovery until they apply (F50).
- [x] Use the same 16px gap between all panels, including below Writing goal (F51).
- [x] Widen the footnote dialog to match the citation dialog (F52).
- [x] Scale manuscript headings below the chapter title (F53).
- [x] Fix the heading outline and add headings for Organize chapters, Idea board and Mind maps (F54).
- [x] Put the novel's title first in the tab title (F55).
- [x] Offer optional smart quotes and dashes, off by default, as a writing preference (F56).
- [x] Replace boxes inside boxes with spacing and headings (F57).
- [x] Cap help text near 70 characters per line (F58).
- [x] Put more space above section headings than below on a phone (F60).
- [x] Browser tests cover the tab title, the heading outline, the remembered details state and smart punctuation.

## Comments

2027-01-01 (agent): Implemented on `feat/writing-page-polish` (ADR 0066).
Book details and smart punctuation are per-device view choices, not book
settings, so the book schema is unchanged; smart punctuation is off by
default, converts only typed characters, and Backspace straight after a
conversion restores what was typed. Empty tools are hidden until they apply,
nested panels are flattened to hairline rules, and panels are 16px apart.
The Idea board and Mind maps headings from F54 came with ticket 14.
