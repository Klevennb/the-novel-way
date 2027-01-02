# 09 — Keep emphasis when pasting from word processors

**What to build:** Pasting styled text from Word or Google Docs is refused, so authors lose their italics. Keep what the manuscript supports and drop the rest. (F31)

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**Completed:** 2027-01-01

- [x] Keep paragraphs, bold, italics and headings the schema supports; drop other styling, classes and unknown elements.
- [x] Tell the author briefly what was removed, without blocking the paste.
- [x] Never paste a partial result silently when parsing fails; fall back to plain text and say so.
- [x] Unit tests use captured clipboard HTML from Word and Google Docs, including nested spans and empty paragraphs. Browser tests cover a paste and the notice.

## Comments

The critique only tried sample HTML. Capture real clipboard data from both products for the fixtures.

2026-12-31 (agent): Implemented on `feat/paste-from-word-processors`
([ADR 0057](../../../docs/adr/0057-paste-keeps-supported-formatting.md)).
A real Word for Microsoft 365 capture is in
`tests/browser/fixtures/clipboard/`. Google Docs needs a signed-in browser,
so it is covered by a hand-written sample of its structure until the
maintainer captures a real copy. Fixture tests run in the browser suite
because Node has no HTML parser.

2026-12-31 (agent): **Parked for the maintainer.** The work is committed on
`feat/paste-from-word-processors` (not pushed, no PR). Left to do:

1. Capture a real Google Docs copy: upload the Word sample document to Google
   Drive, save it as a Google Doc, select all and copy, then paste into a
   page that saves the clipboard's `text/html` and `text/plain` unchanged.
   Add them as `tests/browser/fixtures/clipboard/google-docs.html` and
   `.txt`, with a line in that folder's README.
2. Replace the hand-written Google Docs sample in
   `tests/browser/paste-formatting.spec.ts` with the capture, and adjust
   `manuscript/paste-html.ts` if Google Docs differs from the sample.
3. Run the full release browser suite. A run was stopped after 259 tests
   passed with no failures, to free the working tree.
4. Open the PR and mark this ticket completed.

2027-01-01 (agent): The maintainer captured a real Google Docs copy of the
Word sample. It is in `tests/browser/fixtures/clipboard/google-docs.html` and
`.txt`, and replaces the hand-written sample. It matched the expected
structure (one `<b style="font-weight:normal">` around everything, emphasis
in span styles, `<br>` for the blank line), so `paste-html.ts` needed no
change. A browser test pastes it into the editor and checks that only the two
bold words come out bold. The branch was rebased onto main before the PR.
