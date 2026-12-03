# 02: Validate shared PDF pagination

**What to build:** Demonstrate that one locally generated PDF can supply fixed-page reading, export, and accurate chapter page counts without relying on a server.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

**Completed:** 2026-12-02

- [x] Generate illustrated 50,000-word and 150,000-word fixture books in Chrome and Firefox, including long titles, empty chapters, mixed scripts, tall pictures, and long captions.
- [x] Compare generated PDF bytes, viewer page counts, chapter destinations/ranges, and contents links; demonstrate bounded convergence of generated contents page numbers.
- [x] Check page breaks, widow/orphan behavior, missing glyphs, clipping, image aspect ratios, bundled fonts, and offline media using extracted text and representative rendered pages.
- [x] Demonstrate text selection, annotation/text layers, and keyboard reading; document actual PDF tagging/accessibility limitations rather than claiming unsupported compliance.
- [x] Measure generation time, memory, cancellation, cleanup, and worker feasibility; record compatible dependency versions and observed browser limits.
- [x] Provide runnable fixtures and assertions, record the shared-PDF decision as an ADR only after validation, and revise the proposed approach openly if integrity or pagination requirements cannot be met.

## Comments

Implemented as a runnable fixture experiment. Evidence, evaluated versions, limits, and decisions: [phase-0 report](../../../docs/experiments/phase-0.md). Production features remain in tickets 04–28.
