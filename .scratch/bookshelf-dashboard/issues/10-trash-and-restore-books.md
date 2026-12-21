# 10 — Move books to Trash and restore them

**What to build:** Remove a novel from the main bookshelf through its card menu, keep its complete workspace recoverable in a separate Trash view, and restore it without losing authoring data.

**Blocked by:** 08 — Import JSON transfers through the same flow.

**Status:** ready-for-agent

**Completed:** 2026-12-21

- [x] Add an accessible per-card Move to Trash action and a separate, discoverable book Trash view with Restore. Trashed entries disappear from the main shelf and its search results.
- [x] Save removal state and time atomically while retaining the manuscript, notes, pictures, brainstorming, goals, activity, settings, reading/print positions, last-edited chapter, and any cover metadata/assets already supported by the entry contract.
- [x] Restore the same local entry identity and workspace after reload. Restoring is not an import or a new writing event, and does not overwrite another book.
- [x] Coordinate with active editors before moving an entry to Trash. If work cannot be safely saved/resolved, refuse removal and retain recovery options; fence ownership so delayed or stale saves cannot recreate or modify the trashed entry.
- [x] Every book entry point handles trashed entries explicitly, including existing tabs, direct links, reader/print/progress, backup, and restoration commands. Never silently open a different book.
- [x] Extend import duplicate handling to matches in Trash: require restoring an existing trashed entry before opening it, or allow an independent imported copy without changing the trashed original.
- [x] Preserve assets referenced by trashed entries in cleanup reachability. Nothing is permanently deleted or automatically expired by this ticket.
- [x] Use controlled clocks and browser tests for trash/reload/restore, failed transactions, competing tabs, in-flight saves, duplicate imports involving Trash, and unchanged unrelated entries. Cover-specific integration is also verified when ticket 09 is available and in ticket 11.
- [x] Add the Trash route to offline delivery, update documentation, and run formatter, lint/boundary checks, type checking, relevant tests, and production build.

## Comments

2026-12-21 (agent): Implemented on `bookshelf/trash-and-restore`. Decision in
ADR 0035: library entry v2 adds `trashedAt`; `BookContext` refuses trashed
entries with `BookInTrashError`, fencing every authoring, reading and recovery
command; Trash/restore commit only the entry payload plus an advanced control
generation, and are refused while a tab holds editing control. The Bookshelf
action now awaits release of editing control after a safe flush.

Verified: format, lint/boundaries, typecheck, 489 unit tests, production
build, `book-trash.spec.ts` (5) in Chromium and Firefox, `offline-trash.spec.ts`
in both browsers, and the full Chromium behavior profile (245 passed). Seven
Chromium failures in that run (chapter-note-command-recovery:98, fixed-reader:253,
print-recovery:159 ×2, reader-position:96/154, reader-recovery:22) fail
identically on unmodified `main`; five others were order-dependent and pass
when rerun. The full Firefox behavior profile was not run.
