# Writing page polish: remembered details, smart punctuation, flat panels

Accepted January 1, 2027 for writing-page ticket 17 (critique F46, F50 to
F58 and F60).

The critique's last findings were small, but several touched the same
question: what belongs to the book and what belongs to this device.

## Decision

- **Book details starts closed and remembers, per device.** Its `<details>`
  state is a view choice (`bookDetails`), stored with focus mode and the
  goal line under `the-novel-way:writing-view`
  ([ADR 0061](0061-focus-mode-and-goal-line.md)). It opens on a device
  that left it open, and for a link to `#writing-goal`, such as the one on
  the progress page, without remembering that open: only the author's own
  click on the summary is kept. Its summary and Organize chapters' summary are level 2
  headings, so the page outline no longer skips from the chapter's notes to
  level 3.
- **Smart punctuation is a device choice, off by default.** Writing
  preferences are stored in the book under a strict schema, so adding a
  field there would mean a schema version and a migration for a setting
  about how typing behaves, not about the manuscript. It is a view choice
  instead (`smartPunctuation`), with the checkbox among Writing
  preferences, marked "Kept on this device only".
- **It converts only as the author types, with no new dependency.**
  `manuscript/smart-punctuation.ts` is a pure rule (`smartCharacter`) and a
  small ProseMirror plugin on `handleTextInput`. A straight quote opens
  after the start of a paragraph, a space, a bracket, a dash or another
  opening quote, and closes otherwise, which also makes the apostrophe. A
  second hyphen turns the pair into an em dash. Pasted text, imports and
  text already written never change. Backspace straight after a conversion
  puts back exactly what was typed; undo removes the character like any
  typing. `prosemirror-inputrules` would do the same for quotes but not the
  Backspace rule as we want it, and the whole rule is 30 lines.
- **Tools that cannot apply yet are hidden, not disabled.** The Pictures
  heading, its help and its list appear once the chapter has a picture or
  placeholder; **Insert picture…** stays. **Add note to selected picture**
  needs a picture in the chapter. **Undo last note removal** and its help
  appear after a removal. Legacy recovery appears when it holds an earlier
  book, or when reading them failed, so the error stays visible.
- **Parts of a panel are not panels.** Pictures in the chapter card and the
  writing goal in Book details lose their own border and background and sit
  below a hairline rule; the marker style group loses its border. Panels on
  the writing page are all one `--space` apart. The backup, restore point
  and storage regions below keep their wider separation, because they are
  separate regions of the page, not panels of the writing workspace.
- **Smaller fixes.** The tab title is "_Book title_ · Write · The Novel
  Way", so books are told apart in tabs and history. Manuscript headings
  are 1.35em, 1.2em and 1.1em, below the chapter title. The footnote dialog
  is min(36rem, 100vw − 2rem), the citation dialog's width. Help text is
  held to 70ch. On phones, headings in panels have more space above than
  below.

## Consequences

- Browser tests start every context as a device that left Book details
  open (`tests/browser/fixtures.ts`), since most of them fill its fields.
  `writing-page-polish.spec.ts` stores other view choices first to test the
  real first visit, and covers the tab title, the outline, smart
  punctuation on and off with Backspace, and the hidden tools.
- The book schema, backups and transfers are unchanged. A stored choice
  from before this change reads the new fields as off.
