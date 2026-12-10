# 16: Read responsive scrolling chapters

**What to build:** Read the manuscript as scrolling chapters on desktop or mobile, with chapter navigation, personal reading settings, and a remembered place.

**Blocked by:** 11: Write formatted prose with personal writing settings; 13: Place and annotate manuscript pictures.

**Status:** ready-for-agent

**Completed:** 2026-12-09

- [x] Render validated reader-facing content with headings, emphasis, quotations, scene breaks, pictures, and captions; exclude all notes/excerpts, planning guidance, status badges, brainstorming, and unfilled placeholders.
- [x] Provide a reader table of contents and chapter navigation that respect manuscript order, including title-only chapters and a meaningful empty-book state.
- [x] Persist semantic chapter/block position and offset; reopening or content changes restore the nearest surviving location without depending solely on screen coordinates.
- [x] Configure scrolling-reader typography independently of writing and print settings, with no mutation of underlying manuscript text.
- [x] Validate 360, 390, 768, and 1024 CSS-pixel widths plus desktop, accessible navigation drawers, touch targets, keyboard focus, text scaling, and long titles/words.
- [x] Treat intentionally omitted pictures as caption-only content and surface actionable errors for unexpectedly missing/corrupt assets rather than silently claiming fidelity.
- [x] Test privacy using assertions over rendered content, plus offline reopen, navigation/position, mobile layout, typography independence, and image/caption rendering.
- [x] Run the formatter, lint, TypeScript checks, relevant automated tests and applicable browser journeys, and the production build; meet the project's coverage standards and update affected documentation. Extend available backup, JSON transfer, recovery, and offline checks for any newly persisted data or assets.

## Comments

Implemented as `/reader.html` with the new reader feature. Reader content
narrows the book's manuscript projection to reader-facing blocks: omitted
pictures become captions, and notes, guidance, statuses, groups and
placeholders cannot reach the page. Missing or damaged picture files show
recovery messages in place, plus a chapter alert. Contents use a modal
drawer below 64 rem and a sidebar above it, with previous/next chapter
buttons. Positions are semantic (chapter/block IDs, text offset and ordinal
fallback hints) and reopen at the nearest surviving passage, including after
edits in another tab. As agreed with the author, reader settings and the
reading place live in a separate `reading` store (database version 5) keyed
by book ID, so reading never changes the book or needs editing control. Full
backups carry them as format 3 (format 2 when absent), and transfers as
format 2.

See `docs/adr/0015-scrolling-reader-and-reading-state.md` and
`docs/reviews/ticket-16.md`.
