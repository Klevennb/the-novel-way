# Read the immutable print artifact with semantic fallback

Accepted December 10, 2026 for ticket 19. Database version 6, book schema 8,
backup format 4 and JSON transfer format 3 remain unchanged. Renderer version
3 namespaces chapter and block destinations using encoded identity tuples to
keep block IDs scoped to their chapter and separate from chapter IDs.

The reader offers scrolling and fixed pages on the same route. Fixed pages
reuse PrintWorkspace and PrintService, the configured layout, and the same
PrintArtifact bytes offered by Download PDF. PDF.js renders text and
annotation layers, including contents links. Fit width and bounded zoom change
only the viewer scale. Page Up/Down and unmodified left/right arrows navigate
when the PDF surface has focus. Scrolling remains the accessible semantic
alternative to the untagged PDF; writing stays available during failures.

Reading state gains optional `fixed: { artifactKey, pageIndex }`, with a
zero-based physical index including front matter. Existing state remains
valid; backups, transfers and recovery snapshots carry the optional hint
through their existing validated reading-state boundary. No PDF bytes are
persisted or backed up. Older builds reject the extended reading state rather
than silently discarding it; no release separates these builds.

Semantic chapter/block identity and ordinal fallback remain authoritative.
The PDF already embeds block and chapter destinations. The viewer resolves
each known destination individually (PDF.js getDestinations does not enumerate
these renderer destinations). A new artifact maps the nearest surviving block
to its new page; a matching artifact can reuse its physical index. The first
block beginning on the page, or the block continuing from the preceding page,
is the semantic fallback when leaving fixed pages. This is block-level
precision: a paragraph spanning several pages may return to its beginning
after regeneration. Scrolling retains character offsets until page navigation
chooses a new block. Front matter retains the last manuscript position.

Fixed pages reload stored print settings during book polling, without changing
book revisions or taking editing control. Invalidated artifacts disappear
while a new PDF is prepared. Failures show an actionable message with retry and
leave scrolling available. Viewer mounts are serialized, superseded mounts
close their PDF documents, and teardown aborts PDF.js observers and listeners,
detaches page layers and terminates its worker. The bundled viewer stylesheet,
fonts and worker resources are included in offline preparation.
