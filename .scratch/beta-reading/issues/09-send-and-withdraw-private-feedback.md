# 09 — Send and withdraw private feedback

**What to build:** Let a reader send free-form chapter and overall feedback to the author, return to unsent drafts and withdraw submitted work while the round is active.

**Blocked by:** 05 — Read through a personal link

**Status:** ready-for-agent

- [ ] Associate each response with the reader, round, exact shared version and chapter or overall selection. Show the author the submitted text in that context. Other readers cannot retrieve it.
- [ ] Allow skipping and returning. Save drafts locally, distinguish unsent from submitted and preserve saved drafts across reloads, outages and failed requests. If local storage fails, warn the reader and keep the draft available for recovery before leaving. Never auto-submit on reconnect.
- [ ] Show the audience beside each field. Before every send, preview the displayed name, exact content, recipients, extra data, closure rule and limits on retracting downloaded copies. Keep Privacy & sharing accessible. Recheck access and round state at submission and prevent duplicate sends.
- [ ] Preserve the original submission. Allow withdrawal of a single comment or the whole submission without author approval while active. Remove withdrawn content from author and reader views, without requiring replacement. Refuse all reader access after closure.
- [ ] Exercise draft recovery, connection loss before and after a send, explicit retry, cancellation, withdrawal, competing closure and unauthorized access across personal links. Verify unsent content never reaches the service.
