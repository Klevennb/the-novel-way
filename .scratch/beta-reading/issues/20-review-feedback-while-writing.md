# 20 — Review feedback while writing

**What to build:** Let authors review written feedback in the Beta Reading dashboard and beside the relevant chapter in the Editor view, keeping review decisions private.

**Blocked by:** 09 — Send and withdraw private feedback

**Status:** ready-for-agent

- [ ] Keep the Feedback panel hidden until the book uses beta reading. Show a useful empty state and keyboard navigation. Match the chapter by identity after renames or reorder, and keep overall feedback available on the dashboard.
- [ ] Identify the round, reader, shared version and source chapter of each response. Distinguish feedback on older writing from the current manuscript. Do not attach a removed chapter’s feedback to a different chapter.
- [ ] Track each written answer or comment independently as New, Considering, Accepted, Addressed or Dismissed. Preserve dismissed items for reconsideration. Ratings and choice answers create no review tasks.
- [ ] Persist author-only changes across reloads and keep both views consistent. Never send review decisions to readers or change writing, word counts or progress. Explain failed saves and allow retry.
- [ ] Test separate statuses for responses from different rounds, chapter reorder or removal, dismissal and reopening, withdrawal, another library entry with the same portable identity and keyboard operation.
