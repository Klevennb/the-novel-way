# 10 — Use the width of wide screens

**What to build:** At 1440px the text stays 499px wide with 288px empty on each side. Widen the page and give the space to notes and chapters, keeping the line length. (F45)

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**Completed:** 2026-12-31

- [x] Widen the page to about 72rem on wide screens, keeping the manuscript line length from writing preferences.
- [x] Use the extra width for chapter notes and the chapter list beside the text; keep one column below the current breakpoint.
- [x] Keep the save bar, skip link and keyboard order as they are. (The save bar and skip link are unchanged; keyboard order now follows the new columns, see the comment.)
- [x] Browser tests check the layout at 360px, 1024px and 1440px, including that the text measure doesn't change.

2026-12-31 (agent): Implemented on `feat/use-wide-screens`
([ADR 0058](../../../docs/adr/0058-wide-screens-widen-the-side-column.md)).
Chapter organization moved in the markup to follow the notes, so keyboard
order matches the columns. That departs from "keep keyboard order as it
is"; the ADR explains why.

2026-12-31 (maintainer): Keep the new keyboard order, the more accessible
option. Merged in PR #60.
