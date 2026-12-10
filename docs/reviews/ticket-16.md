# Ticket 16 review

Reviewed December 9, 2026 against `ad0c3fd`. Originating spec:
`.scratch/the-novel-way/issues/16-responsive-scrolling-reader.md`. Decision:
[ADR 0015](../adr/0015-scrolling-reader-and-reading-state.md).

## Decision taken with the author

Reader settings and the reading place live in a separate `reading` store
(database version 5), keyed by book ID, rather than in the book. Storing them
in the book would turn every scroll into a book revision that needs editing
control and conflicts with the writing tab. Full backups and transfers carry
them as an optional extra.

## Defects found and fixed during implementation

**P1 - Reading backups would have broken older apps.** The first design added
`reading.json` to backup format 2, on the assumption that older apps ignore
unknown listed entries. Their archive reader actually refuses any path not on
its allowlist, so they would have rejected the whole backup with "Unsafe or
duplicate archive path." Packages with reading state are now format 3.
Packages without it stay format 2, which older apps still restore.

**P2 - Broken pictures stayed visible.** `.reader-picture img { display:
block }` overrode the `hidden` attribute, as happened in the editor in ticket 15. A global `[hidden] { display: none !important }` rule now lives in the
shared tokens.

**P2 - Drawer choice lost focus.** Choosing a chapter in the contents drawer
focused its heading, but the dialog's asynchronous `close` event then moved
focus back to the Contents button. A chapter choice now leaves focus on the
heading. Dismissing the drawer still returns focus to its opener.

**P2 - The last place was lost on leaving.** A write started during page
unload did not commit, so the final settings change and position were lost.
Settings are now written at once, position writes wait 250 ms instead of
600 ms, and the in-app Write link finishes the write before navigating.
Closing a tab still relies on a best-effort write.

**P3 - Stale picture problems.** A picture that finished loading after the
reader moved to another chapter could add to that chapter's problem count.
Problems are now counted only for the chapter being shown.

## Deliberate behavior changes

- Database version 5 (additive `reading` store). Backup format 3 when reading
  state is present. JSON transfer format 2. Two transfer tests now expect
  format 2 and treat 3 as newer.
- Shared tokens moved from `writing.css` to `src/shared/ui/tokens.css`. The
  writing page imports them and its appearance is unchanged. The new global
  `[hidden]` rule also applies to the writing page.
- The writing page header gains a "Read book" link after "Open experiments".
  It uses the same unsaved-work navigation guard.

## Verification

- Unit (Vitest):
  - `reader-content.test.ts`: reader-facing blocks in manuscript order;
    privacy across notes, excerpts and context, guidance, statuses, targets,
    groups, goal, author, placeholders and trash; omitted pictures as
    captions; decorative alt text; title-only chapters and an empty
    manuscript; the source book left unchanged.
  - `reading-position.test.ts`: exact, moved, nearest-block and
    nearest-chapter resolution, offset clamping, and the binary search.
  - `reading-session.test.ts`: validation bounds, coalesced position writes,
    immediate settings writes, failed-write retention and retry, writes made
    during a write, and unreadable stored state.
  - `reading-backup.test.ts`: format 2 and 3 backups, the format/entry
    match, hash checks, transfer format 1 and 2, and import staging.
- Browser (Chromium and Firefox):
  - `reader.spec.ts`: formatted rendering and pictures. Privacy is asserted
    over `innerText`, `textContent` and the page HTML. It also covers
    caption-only omitted pictures, and missing or damaged files with their
    messages and chapter alert.
  - `reader-position.spec.ts`: navigation order, title-only chapters and
    keyboard focus; reopening at the same block and text offset, including
    after a width change; moved passages, removed passages and removed
    chapters while the reader is open; the no-book and empty-manuscript
    states.
  - `reader-layout.spec.ts`:
    - 360, 390 and 768 px: drawer, focus return and Escape.
    - 1024 and 1440 px: sidebar.
    - No horizontal overflow and 44 px targets with long titles and words.
    - 200% text size.
    - Settings change only reader typography: the stored book is unchanged,
      the writing surface stays at 18 px, and invalid values are refused.
    - The writing page's Read book link.
  - `reader-recovery.spec.ts`: a full backup and a transfer restored into
    fresh databases keep the settings and place, and the reader opens with
    them.
  - `offline-reader.spec.ts` (production build): the reader route opens
    offline for the first time, shows a picture added offline, and restores
    the place and text size after leaving and returning.
- Full suite after the final code change: unit 203 passed; browser 272 passed (Chromium and Firefox); offline (production build) 26 passed; merged coverage 94.3% lines overall, 98.0% for the reader feature; critical editor/persistence code 94.2% lines, 89.6% branches. An earlier full run had three Chromium-only failures caused by dev-server reloads while I edited files; all three passed twice on rerun. Production build, strict TypeScript, lint and boundary checks pass.

## Limitations

- Closing a tab within about a quarter of a second of scrolling can lose that
  last movement, because browsers may abandon writes during unload.
- Concurrent reader tabs follow last-write-wins for settings and place.
- Reading rows for books that were replaced are kept. They are small, and
  ticket 26's cleanup may reclaim them.
- An app older than this version cannot open database version 5, as with
  earlier additive upgrades.
- No screen-reader session was run. Accessibility checks are automated:
  roles and names, focus order, target size, overflow and text scaling.
