# 01: Validate editor fidelity and note anchors

**What to build:** Use a runnable fixture-based editor experiment to establish that manuscript formatting and note attachments can survive editing without content loss before choosing the production adapter.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] Exercise paragraphs, headings, emphasis, quotations, scene breaks, pictures, placeholders, Unicode, empty blocks, and stable block identities through canonical-to-editor-to-canonical round trips.
- [ ] Verify passage anchors through insertion, partial/total deletion, splits, merges, and undo/redo; preserve note bodies and context when an attachment becomes detached.
- [ ] Malformed content, unknown elements, and future versions preserve their original payload and enter a safe diagnostic/read-only state instead of being silently stripped.
- [ ] Run reproducible automated fidelity and anchor assertions in Chrome and Firefox with deterministic fixtures; provide a runnable demonstration and actual results.
- [ ] Evaluate the proposed editor integration behind an editor-independent document boundary, record compatible versions and measured limits, and accept or replace the adapter based on evidence.
- [ ] Record the editor-independent document decision as an ADR only after the experiment supports it; unresolved fidelity failures block completion.
