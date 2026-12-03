# 01: Validate editor fidelity and note anchors

**What to build:** Use a runnable fixture-based editor experiment to establish that manuscript formatting and note attachments can survive editing without content loss before choosing the production adapter.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

**Completed:** 2026-12-02

- [x] Exercise paragraphs, headings, emphasis, quotations, scene breaks, pictures, placeholders, Unicode, empty blocks, and stable block identities through canonical-to-editor-to-canonical round trips.
- [x] Verify passage anchors through insertion, partial/total deletion, splits, merges, and undo/redo; preserve note bodies and context when an attachment becomes detached.
- [x] Malformed content, unknown elements, and future versions preserve their original payload and enter a safe diagnostic/read-only state instead of being silently stripped.
- [x] Run reproducible automated fidelity and anchor assertions in Chrome and Firefox with deterministic fixtures; provide a runnable demonstration and actual results.
- [x] Evaluate the proposed editor integration behind an editor-independent document boundary, record compatible versions and measured limits, and accept or replace the adapter based on evidence.
- [x] Record the editor-independent document decision as an ADR only after the experiment supports it; unresolved fidelity failures block completion.

## Comments

Implemented as a runnable fixture experiment. Evidence, evaluated versions, limits, and decisions: [phase-0 report](../../../docs/experiments/phase-0.md). Production features remain in tickets 04–28.
