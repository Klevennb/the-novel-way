# 06 — PDF export and fixed-page reading

**What to build:** Read footnotes and cited source details at the bottom of the page containing each marker in the downloaded PDF and the shared fixed-page reader.

**Blocked by:** 03 — Citation references in chapters, 04 — Marker styles and automatic ordering

**Status:** ready-for-agent

**Completed:** 2026-12-22

- [x] Render both styles in chapter order with legible superscripts and symbols. Include the relevant source details or footnote text for each occurrence. Exclude private notes, unused citations and trashed chapters.
- [x] Reserve space for footnotes on the marker’s page. Reflow prose as necessary. Clearly indicate continuations for oversized entries and preserve all text without clipping, overlapping the footer or duplicating content.
- [x] Link each marker to its entry and back to that exact occurrence in the PDF and fixed-page reader, including repeated citations. Verify keyboard navigation in the viewer.
- [x] Use the same PDF for download and fixed pages. Changes to cited details, footnotes, markers or style invalidate stale output. Keep chapter ranges, contents links and estimated page counts consistent with the resulting pagination.
- [x] Generate offline. If a reference cannot be rendered, explain the problem and offer recovery or retry without presenting incomplete or stale output as current.
- [x] Inspect generated PDF text, destinations and links in automated tests. Cover page boundaries, long entries, both styles, privacy, layout changes and repeated references. Verify fixed-page navigation and download in a browser.
