# 14 — Give planning its own page

**What to build:** The idea board and mind maps sit below the manuscript; an empty idea board is about 2,100px tall. (F37)

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**Completed:** 2027-01-01

- [x] Move the idea board and mind maps to their own page for the book, linked from the writing header.
- [x] Show connections and trash only when they have content.
- [x] Keep copy-to-board, offline use and backups unchanged; add the page to the build inputs and offline manifest.
- [x] Browser tests cover reaching the page, offline reopening and copy-to-board.

## Comments

Needs a decision: planning is arguably a different kind of session. Confirm the page split before work starts, and record it in an ADR.

2027-01-01 (maintainer): **Decided: yes, planning gets its own page** for the book, linked from the writing header.

2027-01-01 (agent): Implemented on `feat/planning-page` (ADR 0065). Planning
is a page inside the writing workspace, like Citations, opened by a Planning
button in the writing header and addressed as `#planning`, so a reload or an
offline reopen returns to it. It shares the one session, editing control and
autosave rather than duplicating them in a new HTML route. As it is still
`writing.html`, no new build input or offline manifest entry was needed. The
idea board and mind maps are headed sections there, and connections and the
two trash panels show only when they hold something.
