# 16: Read responsive scrolling chapters

**What to build:** Read the manuscript as scrolling chapters on desktop or mobile, with chapter navigation, personal reading settings, and a remembered place.

**Blocked by:** 11: Write formatted prose with personal writing settings; 13: Place and annotate manuscript pictures.

**Status:** ready-for-agent

- [ ] Render validated reader-facing content with headings, emphasis, quotations, scene breaks, pictures, and captions; exclude all notes/excerpts, planning guidance, status badges, brainstorming, and unfilled placeholders.
- [ ] Provide a reader table of contents and chapter navigation that respect manuscript order, including title-only chapters and a meaningful empty-book state.
- [ ] Persist semantic chapter/block position and offset; reopening or content changes restore the nearest surviving location without depending solely on screen coordinates.
- [ ] Configure scrolling-reader typography independently of writing and print settings, with no mutation of underlying manuscript text.
- [ ] Validate 360, 390, 768, and 1024 CSS-pixel widths plus desktop, accessible navigation drawers, touch targets, keyboard focus, text scaling, and long titles/words.
- [ ] Treat intentionally omitted pictures as caption-only content and surface actionable errors for unexpectedly missing/corrupt assets rather than silently claiming fidelity.
- [ ] Test privacy using assertions over rendered content, plus offline reopen, navigation/position, mobile layout, typography independence, and image/caption rendering.
- [ ] Run the formatter, lint, TypeScript checks, relevant automated tests and applicable browser journeys, and the production build; meet the project's coverage standards and update affected documentation. Extend available backup, JSON transfer, recovery, and offline checks for any newly persisted data or assets.
