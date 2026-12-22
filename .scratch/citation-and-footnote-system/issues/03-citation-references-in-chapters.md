# 03 — Citation references in chapters

**What to build:** Cite an existing source at one or more places in the manuscript and manage each reference independently from the editor view.

**Blocked by:** 01 — Citation and references page, 02 — Inline footnotes

**Status:** ready-for-agent

**Completed:** 2026-12-22

- [x] Choose a citation from the active book at the cursor. If the collection is empty, provide a route to create a citation without losing the writing position.
- [x] Give each occurrence its own marker in the chapter’s footnote sequence. Opening it shows the current citation details and returning restores the originating position, including when the same source appears twice.
- [x] Editing a citation updates all its occurrences across chapters. Retargeting or removing one occurrence leaves the other occurrences and the source intact. Undo and redo restore the correct links.
- [x] Block deletion of a citation still used by an active or trashed chapter and identify the affected chapters. Allow deletion after all references are removed. Never silently drop or redirect an unresolved reference.
- [x] Preserve links through chapter reordering, trash and restoration, offline reopening, restore points, book backups and book transfers. Keep citation details and markers out of writing progress.
- [x] Automate repeated references across chapters, keyboard selection and return, edits, guarded deletion, recovery round trips and invalid reference handling.
