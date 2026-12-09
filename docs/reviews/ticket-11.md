# Ticket 11 review

Reviewed December 9, 2026 against `d41881c` (`git diff d41881c`, including the
uncommitted recovery fixes) using the implement skill's two-axis code review.
Implementation commits: `22f8434`, `ce689d7`. Originating spec:
`.scratch/the-novel-way/issues/11-formatted-prose-and-writing-settings.md`.

## Recovery fixes before completion

**P1 - A failed editor's draft was replaced by remote refreshes.** Session
updates still re-rendered the failed editor, so an observed remote revision
rebuilt it from the committed document. Retry then cleared the failure while
the unprocessed draft was gone from the screen and from later recovery copies.

**P1 - Retry silently dropped or overwrote rejected drafts.** Retry passed both
failed-editor drafts and session-rejected drafts to `editDocument`, which is a
no-op without editing control. With control retained, a stale draft could
overwrite a newer committed chapter. Applied drafts were also never autosaved.

**Resolved:** a failed editor is not re-rendered. Rejected drafts record the
chapter document they were written over; retry refuses (keeping the failure
panel, draft and recovery controls) when that base changed, control was lost
or a conflict exists. Successful retries schedule the normal autosave. Twelve
Chromium/Firefox journeys in `tests/browser/formatted-recovery.spec.ts` cover
editor and session failures against read-only and editable remote refreshes,
and successful retry with autosave. They failed before the fixes and pass now.
ADR 0010 records the rule.

## Standards

No content-preservation violation remains. Judgement calls, accepted for this
slice and listed as future cleanup:

- AGENTS.md §3: `writing-view.ts` (≈390 lines) and `writing-session.ts` (≈320)
  exceed the 300-line soft limit; `mountRichWritingView` and `validatePaste`
  exceed the 40-line function aim. Decomposing the writing view into recovery
  and editor-host modules is the natural next split.
- AGENTS.md §4/§7: preference ranges appear in both the view and the schema,
  and font stacks in both the view and CSS; `input.name as keyof` is an
  unchecked assertion. A single preference descriptor table would remove all
  three.
- Duplicated Code: the editable check (`access !== "editable" || conflict`)
  recurs across views and session; draft text flattening duplicates
  `chapterText`; JSON-stringify document equality recurs.
- Primitive Obsession/Mysterious Name: `book/chapter` identity strings, toolbar
  kind strings parsed in two cascades, and names such as `key` and `rawDraft`.
- `EditorSession.mount` still defaults its label to "Fixture chapter"; every
  production caller passes a label.
- Corrupted `?` range separators in the ticket 11 docs were restored to en
  dashes.

## Spec

The two retry defects above were the spec reviewer's most serious findings.
Remaining observations, accepted as limitations:

- Formatting controls are keyboard-reachable buttons with `aria-pressed`;
  there are no in-editor Mod-B/Mod-I shortcuts yet.
- Paste admission rejects nested blocks, so `<blockquote><p>` clipboard shapes
  fall back to the plain-text dialog; pasted `<br>` becomes a line break inside
  a run while plain-text paste splits paragraphs. Neither loses content.
- Schema 4 to 5 normalization now carries chapter trash forward (it would
  otherwise have been emptied in memory).
- JSON transfer is deferred to ticket 15, as ADR 0010 records.

## Executed validation

- Prettier, ESLint with boundary/cycle checks, strict TypeScript, 77 unit tests
  and the production build passed (the existing large-chunk warning remains).
- All 180 development browser checks passed in Chromium and Firefox; the
  combined coverage gate passed immediately after: 93.6% overall lines;
  critical code 94.65% lines, 97.31% functions, 90.88% branches.
- All 20 production offline checks passed.
- Browser checks ran outside the filesystem sandbox, as for earlier tickets.
