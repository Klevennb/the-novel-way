# 06 — Make creating, moving and removing chapters safe

**What to build:** Remove chapter acts at once with focus left on the button, new chapters give no feedback and land outside every act, and moves can split an act. (F21 in part, F23, F24, F25, F26)

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Remove chapter names the chapter, moves it to Trash, shows "Moved to trash" and puts focus on an Undo button that restores it in place.
- [ ] Creating a chapter opens it with focus in its text.
- [ ] A new chapter goes after the current chapter, in its act.
- [ ] Moving a chapter across an act boundary changes its act, so acts stay contiguous.
- [ ] After a move, focus stays on the matching move button and the new position is announced.
- [ ] Unit tests cover insertion and act placement at the edges of acts. Browser tests cover remove and undo, create, a move across an act and the focus after each.
