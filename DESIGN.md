---
name: The Novel Way
description: A quiet writer's desk of paper, ink and tools within reach.
colors:
  desk-cream: "#f8f6ef"
  page-white: "#fffefa"
  control-white: "#ffffff"
  aside-cream: "#f1efe4"
  pine-ink: "#355a42"
  body-ink: "#292d25"
  pencil-gray: "#5b6156"
  rule-sage: "#b9beb0"
  field-sage: "#808677"
  hairline: "#e0e0d7"
  binding-clay: "#9a5836"
  correction-red: "#923521"
  card-ochre: "#6a5a2f"
  card-plum: "#6b3f5c"
typography:
  display:
    fontFamily: "Georgia, serif"
    fontSize: "clamp(2rem, 6vw, 3rem)"
    fontWeight: 700
  headline:
    fontFamily: "Georgia, serif"
    fontSize: "clamp(1.4rem, 1.2rem + 0.8vw, 1.75rem)"
    fontWeight: 600
    lineHeight: 1.2
  title:
    fontFamily: "Georgia, serif"
    fontSize: "1.5rem"
    fontWeight: 700
  manuscript:
    fontFamily: "Georgia, serif"
    fontSize: "18px"
    fontWeight: 400
    lineHeight: 1.7
  reading:
    fontFamily: "Georgia, serif"
    fontSize: "1.25rem"
    fontWeight: 400
    lineHeight: 1.6
  body:
    fontFamily: "system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 600
  help:
    fontFamily: "system-ui, sans-serif"
    fontSize: "0.9rem"
    fontWeight: 400
    lineHeight: 1.5
rounded:
  control: "0.3rem"
  small: "0.375rem"
  panel: "0.5rem"
  pill: "999px"
spacing:
  tight: "0.5rem"
  snug: "0.75rem"
  space: "1rem"
  section: "1.5rem"
components:
  button-primary:
    backgroundColor: "{colors.pine-ink}"
    textColor: "{colors.page-white}"
    typography: "{typography.label}"
    rounded: "{rounded.small}"
    padding: "0.5rem 1rem"
    height: "2.75rem"
  button-outline:
    backgroundColor: "{colors.control-white}"
    textColor: "{colors.pine-ink}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    padding: "0.5rem 0.75rem"
    height: "2.75rem"
  button-danger:
    backgroundColor: "{colors.correction-red}"
    textColor: "{colors.page-white}"
    typography: "{typography.label}"
    rounded: "{rounded.panel}"
    padding: "0.5rem 1rem"
    height: "2.75rem"
  button-quiet:
    textColor: "{colors.pine-ink}"
    padding: "0 0.5rem"
    height: "2.75rem"
  toggle-pressed:
    backgroundColor: "{colors.pine-ink}"
    textColor: "{colors.control-white}"
    rounded: "{rounded.control}"
  input-field:
    backgroundColor: "{colors.control-white}"
    textColor: "{colors.body-ink}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    padding: "0.5rem"
    height: "2.75rem"
  input-search:
    backgroundColor: "{colors.desk-cream}"
    textColor: "{colors.body-ink}"
    rounded: "{rounded.pill}"
    padding: "0 1rem 0 2.5rem"
    height: "2.75rem"
  panel:
    backgroundColor: "{colors.page-white}"
    textColor: "{colors.body-ink}"
    rounded: "{rounded.panel}"
    padding: "1rem"
  book-cover:
    backgroundColor: "{colors.page-white}"
    textColor: "{colors.body-ink}"
    rounded: "{rounded.small}"
    padding: "2.75rem 1rem 1.5rem"
---

# Design System: The Novel Way

## Overview

**Creative North Star: "The Writer's Desk"**

The Novel Way looks like a cleared desk in daylight: a cream surface, a few white sheets, dark green ink, and tools within reach. The page being written or read matters most. Controls sit around it, clearly labeled and quiet, and wait to be used.

The material is paper and ink. Thin rules and small changes in paper tone separate one thing from another. Serif type carries the author's words and the names of things. Sans-serif type carries the tools. Green ink marks what can be acted on, what is selected and where focus is.

The bookshelf is the clearest expression of the system: upright white covers on cream, a short colored stroke on each, and a serif title. It borrows no wood, leather or page-curl effects.

**Key Characteristics:**

- Cream desk, near-white sheets, one green ink
- Serif for titles and manuscript, sans for controls
- Thin borders and tonal layers instead of shadows
- Plain-language labels before icons
- Controls at least 44px tall
- One light theme

## Colors

Warm paper neutrals with a single working ink. Every text color below meets 4.5:1 on cream, page and control white.

### Primary

- **Pine Ink** (#355a42): links, button labels, solid main actions, pressed toggles, selected items, focus rings and the brand mark. It is also the cool cover stroke and the color of positive growth in charts.

### Secondary

- **Binding Clay** (#9a5836): the warm alternative for a cover's short stroke, so neighboring books are easy to tell apart. It has no other role.

### Tertiary

- **Correction Red** (#923521): errors, failed or missing content, detached notes and permanent removal.
- **Card Ochre** (#6a5a2f) and **Card Plum** (#6b3f5c): the edge color of place and scene cards on the idea board. Character cards use Pine Ink and loose ideas use Pencil Gray. Each card also names its type in text.

### Neutral

- **Desk Cream** (#f8f6ef): the page background everywhere.
- **Page White** (#fffefa): sheets laid on the desk, such as panels, top bars, dialogs and book covers.
- **Control White** (#ffffff): the fill of outlined buttons and most fields.
- **Aside Cream** (#f1efe4): notices that change what a page can do: the previous-PDF notice on the Print page, and the read-only notice and inert chapter text of a read-only writing tab.
- **Body Ink** (#292d25): all main text.
- **Pencil Gray** (#5b6156): secondary text, hints, metadata and connecting lines.
- **Rule Sage** (#b9beb0): borders of panels, buttons and table rows, whose text or content already identifies them.
- **Field Sage** (#808677): the edges of text fields, selects and the chapter text, where the edge is what shows the field. It has 3.75:1 contrast on Control White and 3.47:1 on Desk Cream.
- **Hairline** (#e0e0d7): decorative edges only, such as cover borders, the bookshelf header rule and the rules between groups inside a card.

### Named Rules

**The One Ink Rule.** Pine Ink is the only interactive color. If something is green it can be used, is selected or has focus; the brand mark, cover strokes, card edges and charts are the only exceptions.

**The Red Means Loss Rule.** Correction Red is reserved for errors, missing content and permanent removal. It never decorates and never signals mere importance.

**The Never Color Alone Rule.** Every color cue has a second cue: a word, a heavier border or a different shape.

## Typography

**Display Font:** Georgia (with serif)
**Body Font:** system-ui (with sans-serif)
**Print Fonts:** Noto Serif and Noto Sans, bundled for PDFs and chosen in Print layout

Georgia gives titles and prose a bookish, sturdy voice. The system sans keeps controls plain and familiar, and needs no download.

### Hierarchy

- **Display** (700, clamp(2rem, 6vw, 3rem)): the book title on the setup and writing pages.
- **Headline** (600, clamp(1.4rem, 1.2rem + 0.8vw, 1.75rem), 1.2): page titles in compact layouts, such as My Novels.
- **Title** (700, 1.5rem): chapter titles in the editor and the Print page title. Reader chapter titles are 1.6em of the reading size.
- **Manuscript headings** (1.35em, 1.2em and 1.1em of the writing size for levels 1 to 3): headings inside the chapter text stay smaller than the chapter title above them.
- **Manuscript** (400, 18px, 1.7): the editor's default. The author can change it.
- **Reading** (400, 1.25rem, 1.6): the Reader's default, on a measure of 36em. The author can change it.
- **Body** (400, 1rem, 1.5): interface text, tables and dialogs.
- **Label** (600, 1rem): field labels, table headings and main-action buttons. Outlined buttons use weight 400.
- **Help** (400, 0.9rem, 1.5): hints and status text, usually in Pencil Gray, with lines held to 70ch. Bookshelf metadata goes down to 0.8rem.

### Named Rules

**The Words and Tools Rule.** Page, book, chapter and dialog titles, and all manuscript text, are Georgia. Buttons, labels, fields, tables, hints and status messages are sans-serif.

**The Author's Type Rule.** Manuscript and reading type follow the author's settings through the `--writing-*` and `--reading-*` properties. Never hardcode a font, size, line height or measure over them. Print layout is a third, separate set of choices.

## Layout

Most pages are one centered column on the desk, with panels stacked inside it. Spacing is built on a 1rem step (`--space`), with 0.5rem and 0.75rem inside controls and groups, and 1.5rem or more between sections.

- **Page widths:** min(72rem, 90%) for the bookshelf and Beta Reading, 72rem for Progress, and 56rem for writing, widening to 72rem from 76rem. Print uses the full width.
- **Writing:** a compact header, the save bar, then two columns, chapter 2 to notes 1, becoming one at 48rem. The side column holds the chapter's notes, then Organize chapters; it stays in view under the save bar while the chapter scrolls, and scrolls in its own frame when taller than the window. From 76rem the text keeps its 56rem-page width and the side column takes the rest. The chapter's title and switcher share a row above the text, and the book's details follow the columns, their lines held to 70ch. Every panel on the writing page is one `--space` (16px) from the next; Book backup, Restore points and Storage are separate page regions below it, further apart. Book details starts closed and remembers, per device, whether it was left open; a link to `#writing-goal` opens it. Tools that cannot apply yet are hidden, not greyed: the Pictures heading and list until the chapter has a picture, the picture-note button, the undo-removal button and legacy recovery. The idea board and mind maps are on the **Planning** page, opened from the header like Citations and references, each a card with its panels split by hairline rules. **Focus mode** keeps only the save bar, the chapter title and the text, centred at the width the text always has; the save bar narrows to match until a failure brings it back at full width.
- **Print:** two columns, 3 to 2, from 64rem.
- **Reader:** a 17rem contents sidebar beside the chapter from 64rem. Below that, contents opens as a drawer of min(22rem, 90vw).
- **Bookshelf:** covers fill the row at a minimum of 9.5rem each, giving six at 1280px and two at 360px.
- **Phones:** bars wrap and definition lists become one column at 40rem. Below 48rem, section headings inside panels have 1.5em above and 0.5em below, so each sits with what it names.

Every layout must work from 360px wide and at doubled text size without horizontal page scrolling. Long titles, links and names wrap. Only boards, maps, tables, fixed pages and the writing page's side column may scroll inside their own frame.

## Elevation & Depth

The desk is flat. Depth comes from paper tone (Desk Cream, then Page White, then Control White) and a 1px Rule Sage border. Shadows are small and belong only to covers and menus.

### Shadow Vocabulary

- **Cover rest** (`box-shadow: 0 1px 2px rgb(41 45 37 / 6%)`): a book cover lying on the desk.
- **Cover lift** (`box-shadow: 0 0.25rem 0.75rem rgb(41 45 37 / 10%)`): the same cover on hover, with a Pine Ink border.
- **Menu** (`box-shadow: 0 0.25rem 0.75rem rgb(0 0 0 / 15%)`): the open card menu.
- **Selection ring** (`box-shadow: 0 0 0 3px #355a42`): the current idea card or map node. This is a state, not depth.

### Named Rules

**The Flat Desk Rule.** Panels, buttons and bars have no shadow. If a panel needs one to be noticed, fix its spacing or its border.

## Shapes

Corners are gently eased, never round. Controls use 0.3rem, covers and the brand mark 0.375rem, and panels and dialogs 0.5rem. The bookshelf search is the one pill (999px). Book covers keep a 2:3 upright ratio.

Borders carry meaning:

- **Solid 1px:** an ordinary edge.
- **Solid 2px Pine Ink:** the current item, or a panel asking for confirmation.
- **4px leading edge:** an open round, a recovery key or an earlier PDF in Pine Ink; a closing warning in Correction Red. Idea cards use 0.4rem.
- **Dashed:** something is absent, such as an empty picture place, a missing file or an unavailable book.
- **Dotted:** a picture deliberately left out by a transfer.

## Components

### Buttons

Plain, labeled and steady. They have no motion or hover color unless noted.

- **Outline (default):** Control White, 1px Rule Sage border, Pine Ink label, 0.5rem 0.75rem padding, 0.3rem corners.
- **Primary:** solid Pine Ink with a Page White label at weight 600, 0.5rem 1rem padding, 0.375rem corners.
- **Danger:** solid Correction Red with a Page White label. Used only to confirm permanent removal, beside an outlined Cancel.
- **Quiet:** a text action with no border, at 0.9rem and weight 600, underlined on hover. Used for Import novel and Trash.
- **Toggle:** an outline button that turns solid Pine Ink when pressed. The pressed state is also exposed to assistive technology.
- **Focus:** a 3px solid Pine Ink outline, offset 3px. Bookshelf menus, notices and removal dialogs use 2px and 2px. The chapter text, a large surface you sit inside, takes a 2px Pine Ink edge inside its border instead.
- **Disabled:** 60 to 65% opacity or a Pencil Gray label, with a default cursor.
- **Toolbar:** the formatting buttons sit in named groups (Text style, History, Block type, Insert), 4px apart inside a group and 24px apart between groups, 12px between rows. Whitespace separates the groups, not dividers. A group wraps whole before its own buttons split, and History sits at the end of the first row. Toolbar buttons use 0.625rem side padding and no outer margin.

**The One Solid Action Rule.** Each view, form or dialog has at most one solid green button: its main action. Everything else is outlined or quiet. Pressed toggles and the open chapter in the chapter list show a state, so they do not count. On the writing page every form and dialog marks its main action with `data-main`, except Book details, Writing goal and chapter details, which save as typed and have none, and only the three permanent removals (Remove restore point, Remove permanently, Reclaim files) use Danger, marked `data-danger`. Moving a chapter, card, map or note away is reversible and stays outlined.

### Cards / Containers

- **Panel:** Page White, 1px Rule Sage border, 0.5rem corners. Padding is 1rem, or clamp(1rem, 4vw, 2rem) on the writing page and the beta reader's welcome page.
- **Dialog:** a panel over a translucent Body Ink backdrop (#292d2580), at most 36rem wide. The footnote dialog is a steady min(36rem, 100vw − 2rem), so its text box has room.
- **Part of a panel:** never a panel of its own. Pictures in the chapter card and the writing goal in Book details sit on the panel's surface below a 1px Hairline rule; the marker choice is a plain option group. Nested borders and backgrounds are not used.

### Inputs / Fields

- **Style:** 1px Field Sage border, 0.3rem corners, 0.5rem padding, at least 44px tall, with the label above in sans.
- **Checkbox and radio:** a native 1.25rem control. The whole labeled row is the 44px target, with its hint indented 1.75rem beneath.
- **Error:** a Correction Red message in words beside the field. Citation fields also turn their border red.

### Navigation

- **Bookshelf link:** a left arrow and "Bookshelf" at the top left of every book page, weight 600.
- **Top bar:** Page White with a bottom rule. The book title is on the left and page links are outline buttons on the right. The Reader's bar stays in view while scrolling.
- **Writing header:** no bar. The Bookshelf link and the book title share a row, with the page links as outline buttons on the row below. The save bar beneath it stays in view.
- **Skip link:** "Skip to chapter text" is the first stop on the writing page. It appears at the top left, outlined in Pine Ink, only while it has focus.
- **Contents entry:** a full-width outline button. The current chapter has a 2px Pine Ink border and weight 700.

### Note Marks

- **Passage with a note:** in the chapter editor only, a 10% Pine Ink tint with a 2px dotted Pine Ink underline, offset 0.3em. It is green because it can be used: a click shows the note, and Ctrl+Alt+M (⌘⌥M) from inside it moves focus to the note. Its hover text says so. The reader, PDF and stored book never show it.

### Status Text

Save and progress states are written out in words: Unsaved, Saving, Saved, Save failed. Failures use Correction Red and place their recovery actions beside them. Out-of-date counts turn italic and Pencil Gray.

On the writing page, status lives in a **save bar** that stays at the top of the window while the book scrolls: the status in bold, the word count, then Retry save (only after a failure), Download recovery copy and Focus mode on the right. In focus mode only **Leave focus mode** stays there until a save fails.

The optional **goal line** sits between the chapter title and the text in 0.9rem Pencil Gray control type with tabular figures, such as "60 words today · 1,607 left today". It is quiet on purpose: never colored, never announced. It is Desk Cream with a hairline border. A failed save turns its border and status Correction Red and shows the error and "Trying again automatically" on their own lines. When a full backup is due, a Pencil Gray line after the word count says so, with a Pine Ink **Go to backup** link; it is never red, because nothing has been lost.

The **Book backup** card has one download, **Back up this book**, with restore beside it. Transfer, the transfer backup check and legacy recovery sit under a collapsed **More download options** summary at the card's foot. Inside it they are plain groups with level 3 headings, split by hairline rules, never cards of their own.

A read-only tab shows an Aside Cream notice with a Pencil Gray border right under the save bar, saying why nothing typed is saved, with Take editing control beside it. Its chapter text turns Aside Cream with a dashed border.

### Book Cover (signature)

A 2:3 Page White sheet with a hairline border and a serif title. A 1.1rem by 2px stroke sits near its top left corner in Pine Ink or Binding Clay. A custom picture replaces both and shows the title over a dark fade. Metadata sits beneath the cover in sans. On hover the border turns Pine Ink and the cover lifts over 0.15s; reduced motion removes the transition.

### Idea Card and Map Node (signature)

- **Idea card:** 180 by 96px, with a 0.4rem leading edge colored by type and the type written at the top.
- **Map node:** 180 by 44px on one line. The central topic has a 2px Pine Ink border and weight 700.
- **States:** selected items get the 3px ring, dragged items drop to 85% opacity and drop targets get a dashed outline.

## Do's and Don'ts

### Do:

- **Do** use the shared properties in `src/shared/ui/tokens.css` before adding a value.
- **Do** make the single main action solid Pine Ink (#355a42) and outline the rest.
- **Do** set titles and manuscript in Georgia, and controls in `var(--control-font)`.
- **Do** give every control a 44px (2.75rem) target and the 3px focus outline.
- **Do** state save, sharing and failure states in words.
- **Do** show manuscript through the shared reader styles, so the Reader and beta readers see the same page.
- **Do** honor reduced motion whenever a transition is added.

### Don't:

- **Don't** add physical shelves, wood textures or heavy 3D effects.
- **Don't** put shadows on panels, buttons or bars.
- **Don't** introduce a second interactive color, or use Correction Red (#923521) for emphasis.
- **Don't** use Hairline (#e0e0d7) as the only edge that identifies a control.
- **Don't** let interface styling override the author's writing, reading or print settings.
- **Don't** copy the wording or Folio branding found in `reference/`.

## Known Gaps

Where the app does not yet follow this system. Follow the rules above in new work, and close these gaps when a page is next changed.

- **Type:** the setup page sets buttons, labels and fields in Georgia. Progress and Beta Reading set their page titles in sans.
- **Main actions:** the writing page follows the One Solid Action Rule. Other pages still outline every button, including Create book and Download PDF.
- **Target size:** some setup fields are 37px tall. The writing page's buttons and fields meet 44px.
- **Field borders:** the writing page uses Field Sage. Fields on the other pages still use Rule Sage, at only 1.9:1 against white; WCAG 2.2 AA asks for 3:1 where a border is what identifies a field.
- **Native controls:** outside the writing page, checkboxes and radio buttons use the browser's accent color, often blue, instead of Pine Ink.
- **Corners:** the 0.3rem control radius is now `--radius-control`, used across the writing page. Other pages still repeat 0.3rem by hand, and dialog buttons use 0.5rem.
- **Reader title:** at desktop widths the chapter title starts to the left of the text, because its 36em measure is calculated from its own larger font size.
- **Undecided:** section headings inside panels are serif on the writing page and sans elsewhere. No rule has been chosen.
