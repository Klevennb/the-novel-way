# Paste keeps the formatting the manuscript supports

Accepted December 31, 2026 for writing-page ticket 09. This replaces the
paste rule in [ADR 0010](0010-formatted-writing-and-preferences.md).

ADR 0010 made paste an admission boundary: any element, attribute or
style the manuscript could not hold refused the whole paste and offered
plain text. Word and Google Docs put fonts, classes and styled spans on
every copy, so pasting a chapter from either was always refused, and the
plain-text choice lost its italics. Authors who draft elsewhere had to
redo their emphasis by hand.

## Decision

`readPaste` (`manuscript/paste.ts`) reads pasted HTML into an inert
document and keeps paragraphs, headings 1 to 3, quotations, scene breaks,
line breaks, bold and italics. Everything else is left out, and its text
is kept:

- Emphasis comes from tags and from inline `font-weight` and `font-style`,
  so Google Docs' `<b style="font-weight:normal">` wrapper is not bold and
  its styled spans are. Word's `mso-` properties are ignored.
- Lists, table cells, headings 4 to 6 and nested blocks become paragraphs,
  or quotations inside a quotation. Word's Quote styles are quotations;
  their stylesheet italic is the style, so only text set apart from it
  stays italic.
- Word's list bullets and numbers (`mso-list:Ignore`), hidden text,
  pictures, scripts, forms and embedded media are left out with their
  contents. Source line breaks inside Word's markup read as spaces;
  blank Word and Google Docs paragraphs stay empty paragraphs.
- Each kind of formatting left out is reported, and the writing page
  shows a short note naming it ("Pasted. Left out: links, list
  formatting."). The note does not block the paste.

When the markup cannot be read, or holds none of the clipboard's text,
the plain text is pasted whole and the note says the formatting could
not be read. A partial result is never pasted.

Footnotes, citation references and pictures copied from a manuscript
still open the plain-text decision of
[ADR 0038](0038-inline-footnotes.md). Pasting them would re-create or
drop them, which is the author's choice to make. A picture file on the
clipboard is not pasted; the note points to the Pictures panel.

Pasted identities are still ignored and fresh block IDs assigned, and an
empty paste still never erases a selection.

## Consequences

- Tests read real Word for Microsoft 365 and Google Docs clipboard
  captures (`tests/browser/fixtures/clipboard/`) in Chromium and Firefox,
  whose HTML parsers the app uses. The Google Docs capture, added January
  1, 2027, matched the structure the code expected, so the reader needed no
  change for it. Unit tests
  in Node have no HTML parser, so the fixture tests are browser tests, as
  the paste tests before them.
- Underlining is left out rather than turned into italics. Manuscript
  conventions that underline for italics would need an explicit choice.
- Spaces in pasted text are kept as they are; only line breaks in the
  markup collapse. A web page with runs of spaces pastes them all.
- No dependencies are added and the document schema is unchanged.
