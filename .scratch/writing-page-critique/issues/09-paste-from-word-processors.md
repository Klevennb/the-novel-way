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

2026-12-31 (agent): Implemented on `feat/paste-from-word-processors`
([ADR 0057](../../../docs/adr/0057-paste-keeps-supported-formatting.md)).
A real Word for Microsoft 365 capture is in
`tests/browser/fixtures/clipboard/`. Google Docs needs a signed-in browser,
so it is covered by a hand-written sample of its structure until the
maintainer captures a real copy. Fixture tests run in the browser suite
because Node has no HTML parser.
