# 09 — Keep emphasis when pasting from word processors

**What to build:** Pasting styled text from Word or Google Docs is refused, so authors lose their italics. Keep what the manuscript supports and drop the rest. (F31)

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Keep paragraphs, bold, italics and headings the schema supports; drop other styling, classes and unknown elements.
- [ ] Tell the author briefly what was removed, without blocking the paste.
- [ ] Never paste a partial result silently when parsing fails; fall back to plain text and say so.
- [ ] Unit tests use captured clipboard HTML from Word and Google Docs, including nested spans and empty paragraphs. Browser tests cover a paste and the notice.

## Comments

The critique only tried sample HTML. Capture real clipboard data from both products for the fixtures.
