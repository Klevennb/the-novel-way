# 06 — Make creating, moving and removing chapters safe

**What to build:** Remove chapter acts at once with focus left on the button, new chapters give no feedback and land outside every act, and moves can split an act. (F21 in part, F23, F24, F25, F26)

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**Completed:** 2026-12-30

- [x] Remove chapter names the chapter, moves it to Trash, shows "Moved to trash" and puts focus on an Undo button that restores it in place.
- [x] Creating a chapter opens it with focus in its text.
- [x] A new chapter goes after the current chapter, in its act.
- [x] Moving a chapter across an act boundary changes its act, so acts stay contiguous.
- [x] After a move, focus stays on the matching move button and the new position is announced.
- [x] Unit tests cover insertion and act placement at the edges of acts. Browser tests cover remove and undo, create, a move across an act and the focus after each.

## Comments

- Recorded in ADR 0055, which amends ADR 0009. No schema change; books
  whose acts already interleave stay valid.
- Choosing an act in **Chapter act** still changes membership without moving
  the chapter, so it can still interleave acts. Moving the chapter to the
  end of the chosen act would match; left for later.
