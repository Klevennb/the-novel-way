# Phase-0 implementation review

Baseline: `720b6fc`. Implementation commit reviewed: `ccd7e86`. Two independent reviewers examined standards and specification compliance for tickets 01–03. Their findings were reproduced before fixes; both reviewers subsequently confirmed the fixes by inspecting the code. Executed checks and measurements are in the [experiment report](../experiments/phase-0.md).

## Standards

- **P1 — Unvalidated persisted revision metadata.** The repository trusted typed IndexedDB records, allowing an infinite revision to defeat conflict detection. This violated AGENTS.md's persisted-data validation requirements. The adapter now validates pointers, dataset status, source revisions, and expected heads, and rejects safe-integer overflow. Real browser regressions cover infinity, the maximum revision, and an inactive pointer target; failed saves preserve the original book.
- **P2 — Corrupt pictures could be omitted silently.** Prefix-only PNG validation allowed the renderer to warn and return a PDF missing its picture, violating explicit error handling and content preservation. The worker now checks the PNG signature, decodes the bytes, verifies dimensions, and closes its temporary bitmap. Regressions cover corrupt data, JPEG bytes mislabeled as PNG, and mismatched dimensions.
- **Low-priority judgment — Duplicated detachment construction.** Range and picture deletion duplicated the detached-note shape. A shared helper now preserves the same context for both paths. This was a maintainability heuristic, not a hard standards violation.

## Spec

- **P2 — A fully deleted passage spanning blocks remained attached.** Ticket 01 requires anchors to survive partial/total deletion, splits, merges, and undo/redo without losing note context. Structural boundaries alone previously counted as a surviving range. Mapping now requires actual surviving text. The regression splits an anchored passage, deletes both fragments, checks detachment/context, and verifies exact undo/redo restoration.

No unrequested production scope was found. Tickets 04–28 remain deferred.

Findings: Standards 3 addressed, none remaining; Spec 1 addressed, none remaining. No unresolved issue remains within either reviewed axis.
