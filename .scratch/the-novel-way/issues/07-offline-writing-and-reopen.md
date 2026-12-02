# 07: Reopen and write offline

**What to build:** After successful offline preparation, reopen a saved book and continue writing without a network connection.

**Blocked by:** 04: Write, save, and reopen a first chapter.

**Status:** ready-for-agent

- [ ] Expose preparation progress, success, and actionable failure states; distinguish first-load network requirements from an already prepared offline application.
- [ ] Cache versioned application assets and required local fonts, dependencies, and worker resources; core writing makes no third-party service requests.
- [ ] A production build reopens an existing book offline, loads required navigation routes, accepts edits, commits them, and reopens those edits successfully in Chrome and Firefox.
- [ ] Partial cache preparation or missing assets produces an actionable state without modifying book storage.
- [ ] Installing an available application update does not force reload during unsaved editing; coordinate richer migration/update recovery with the later storage-safety ticket.
- [ ] Add production-browser offline journeys and require each later feature to include its new assets and routes in offline verification.
- [ ] Run the formatter, lint, TypeScript checks, relevant automated tests and applicable browser journeys, and the production build; meet the project's coverage standards and update affected documentation. Extend available backup, JSON transfer, recovery, and offline checks for any newly persisted data or assets.
