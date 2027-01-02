# Using The Novel Way

Retained copies from an earlier replaced book appear separately under
**Earlier books and legacy recovery**, inside **More download options** in the
backup area. They remain in this
browser but are excluded from the current book's restore-point list and new
backup files. Review a legacy copy to restore it explicitly; the current saved
book is preserved first. For records this app cannot read, download the legacy
storage diagnostic and keep it for recovery with a compatible app. A diagnostic
is not an importable full backup.

[Back to the README](../README.md) · [Development guide](development.md) ·
[Recovery checklist](recovery-checklist.md)

The Novel Way keeps a library of novels in your browser. It supports Chrome and
Firefox, with writing, reading, planning, and PDF generation performed locally.
There are no accounts or cloud synchronization. Exports are full backups
(`.novelway`), JSON book transfers, and PDFs.

## Contents

- [Start a book](#start-a-book)
- [Keep citations and references](#keep-citations-and-references)
- [Add footnotes](#add-footnotes)
- [Choose numbers or symbols for markers](#choose-numbers-or-symbols-for-markers)
- [Cite sources in chapters](#cite-sources-in-chapters)
- [Organize chapters](#organize-chapters)
- [Write and format](#write-and-format)
- [Add pictures](#add-pictures)
- [Keep private notes](#keep-private-notes)
- [Explore ideas](#explore-ideas)
- [Read your book](#read-your-book)
- [Make a PDF](#make-a-pdf)
- [Track progress and goals](#track-progress-and-goals)
- [Saving and editing control](#saving-and-editing-control)
- [Backups, transfers, and recovery](#backups-transfers-and-recovery)
- [Work offline and install updates](#work-offline-and-install-updates)

## Start a book

Open **My Novels** at `/`. Select an existing card to resume, or choose
**Start New Novel** to add a book. **Bookshelf** returns you here from
any book view. If saving fails, stay in the editor and retry or download your
draft before continuing.

Type in **Search by title or author** to narrow the shelf as you type. Matching
ignores letter case and extra spaces but not accents, and never searches
manuscript text. **Start New Novel** stays first. If nothing matches, choose
**Clear search** to see every novel again. Edits made in other tabs update the
shelf without reloading.

### Move a novel to Trash

Return to **Bookshelf** first, so the novel saves and is no longer open for
writing. Choose the **⋯** actions button on its card, then **Move to Trash**.
The card leaves the shelf and search, and **Undo** brings it back. Open
**Trash** beside **Import novel** to see trashed novels and **Restore** one.
Trash keeps everything: chapters, notes, pictures, brainstorming, goals,
settings, reading place, history and cover. Nothing is deleted
automatically.

If another tab is still writing in the novel, nothing is moved. Use
**Bookshelf** in that tab and try again. Links to a trashed novel show
**This novel is in Trash** instead of opening another book. Importing a file
whose novel is in Trash asks you to restore it first, or adds a separate copy.

### Remove a novel permanently

A novel must stay in Trash for 30 days before it can be removed. Until then,
Trash shows the date removal becomes available. Afterwards, choose **Remove
permanently** on its row. The confirmation names the novel and explains that
its chapters, notes, brainstorming, goal, settings, reading place and restore
points are deleted from this browser and cannot be recovered. **Cancel** is
selected first; choosing it or pressing Escape changes nothing. To keep a
copy, restore the novel and download a full backup before removing it.

Pictures and the cover stay while another novel, such as an imported copy, or
a recovery copy uses them. Storage cleanup frees the rest later. Other novels
are never changed. If the novel was restored or changed in another tab, or a
tab still has it open, nothing is removed.

Choose a starting template:

| Template                 | Starting structure                |
| ------------------------ | --------------------------------- |
| Blank beginning          | One chapter                       |
| Light outline            | Six chapters                      |
| Guided three-act outline | Nine chapters in three act groups |

All starter manuscript text is empty. Optional guidance lives in editable,
private chapter notes. Enter the book's title and optional author, choose a chapter, and
write. An optional writing goal suggests 50,000 words over 30 days; you can
change its target and dates.

Unfinished setup resumes after a reload in the same tab. It is temporary setup,
not a saved book or backup. Existing books reopen directly. A fresh installation
can also restore a full backup or import a JSON transfer without first creating
a template book.

To add a book later, follow [Start another book](#start-another-book).

### Customize a bookshelf cover

Open the novel and expand **Book details**, which starts closed and stays
the way you last left it on this device. Choose **Upload cover** or
**Change cover** and select a JPEG, PNG or WebP file up to 20 MiB, 16,384
pixels per side and 40 megapixels. Wait for **Saved**. **Remove cover**
returns to the title card. These changes leave the manuscript, word count,
reader and PDF untouched.

A full backup includes available cover files. After a JSON transfer,
Book details shows the omitted file name. Use **Change cover** to choose
the image again. The shelf shows the title until an image is available.

## Keep citations and references

Choose **Citations and references** in the editor header. Pick a source
type, enter a title and any authors, publisher, date, web address or other
details, then choose **Add citation**. Web addresses must start with
`https://` or `http://`; other addresses are refused with the draft kept.
Use **Edit** and **Save citation** to change a source. **Delete** removes it
and offers **Undo delete**. A source that a chapter still cites cannot be
deleted; the message names the chapters, including any in the trash.
**Back to writing** returns to the editor with your writing as you left it. Citations save with the book, need editing
control, never change word counts, and are kept in restore points, backups
and transfers.

## Add footnotes

Place the cursor where the footnote belongs and choose **Insert footnote**
in the formatting controls. Type the footnote text and choose **Save
footnote**. A numbered superscript appears; numbers follow reading order in
each chapter and update as you add or remove footnotes.

To read or change a footnote, click its number, or move onto it with the
arrow keys and press Enter. **Remove footnote** deletes it; **Undo** brings it
back. Escape keeps any text you typed; choose **Cancel** to discard it.
Footnotes never change word counts. They are saved with the chapter and kept
in restore points, backups and transfers. The reader, fixed pages and the
PDF show them.

## Choose numbers or symbols for markers

Footnotes and citations are numbered 1, 2, 3 by default. To use symbols
instead, open **Book details** and choose **Symbols (\*, †, ‡, §)** under
**Footnote and citation markers**. Use the arrow keys to move between the
two choices. The change applies at once to every chapter in the book. After
§, symbols double (\*\*, ††, ‡‡, §§), then triple, so no two markers in a
chapter look alike.

Each chapter starts again at 1 or \*, and labels update as you add, remove,
move or undo markers. Switching never changes your footnotes, citations,
text or word counts, and you can switch back at any time. The choice is
saved with the book and kept in restore points, backups and transfers.
Screen readers announce markers by number, such as "Footnote 3", in either
style.

## Cite sources in chapters

Place the cursor where the citation belongs and choose **Cite source** in the
formatting controls. Choose a source from your citations and choose **Insert
citation**. A numbered marker appears in the same numbering as your
footnotes. Cite the same source as often as you need; each place gets its
own number. If you have no citations yet, choose **Add a citation**. Add the
source on the Citations and references page, then choose **Back to
writing**. You return to the same place, ready to cite it.

To see a citation's details, click its number, or move onto it with the arrow
keys and press Enter. The details are always current: editing a source on the
Citations and references page changes it everywhere it is cited. Use **Cite a
different source** and **Use this source** to change this one place, or
**Remove citation reference** to remove it. Other places and the source itself
stay as they are, and **Undo** brings back what you changed. Citations never
change word counts. Recovering a chapter from a restore point also brings
back any source it cites that you deleted since. The reader, fixed pages and
the PDF show citations.

## Organize chapters

Open **Organize chapters** to create or rename chapters. A new chapter goes
after the one you're writing, in the same act, and opens ready for writing.
Drag chapters to reorder them, or use the keyboard-accessible move buttons.
You can assign optional act groups, set an editorial status, and give a
chapter a positive whole-number word target. Status is independent of length.
Empty manuscripts and empty acts are supported.

Moves keep each act together. At the edge of an act, **Move chapter up** or
**Move chapter down** first moves the chapter into the next act (or out of
acts) without changing its place; the next press moves it on. A dragged
chapter takes the place and act of the chapter you drop it on. After each
move, the panel says where the chapter now is.

**Remove chapter** names the chapter it removes. Removing a chapter moves its
writing, notes, status, target, and ordering context into **Chapter trash**,
and **Undo removal** puts it straight back. **Restore** in the trash brings
it back later without replacing newer chapters. Full backups include chapter
trash and its activity history.

Removing or restoring chapters records labeled negative or positive manuscript
growth. Renaming and moving chapters do not add growth.

Chapter details save as you type. Details that cannot be saved yet, such as an
empty title or a word target of zero, wait in the form: the save bar shows
**Unsaved** and names them, and **Discard chapter details** puts back what is
saved. Until then they hold chapter changes, and navigation guards and recovery
downloads keep them.

## Write and format

The editor supports paragraphs, three heading levels, bold, italic, quotations,
and scene breaks. Select text and use the keyboard-accessible formatting
buttons. They come in four groups: text style (Bold, Italic), history (Undo,
Redo), block type (Paragraph, the headings and Quotation) and insert (Scene
break, footnotes and citations). Scene breaks go after the selected block
without removing its prose.

While you type, the page scrolls to keep about three lines of space below the
line you are writing. Clicking in the text never moves the page.

Undo/Redo and Ctrl/Cmd+Z restore content and formatting within the current
chapter editing session. Changing chapters or reopening starts a new undo history.

### Paste text

Paste accepts supported semantic HTML and plain text. Unsupported elements,
styles, links, lists, pictures, and nested block structures open a warning before
the manuscript changes. Choose **Paste plain text** or **Cancel paste**; the app
does not silently strip unsupported content into the manuscript.

Clipboard pictures without text cannot be pasted as plain text. Use the
**Pictures** panel instead.

### Adjust your writing surface

**Writing preferences** controls font family, size, line height, surface margins,
first-line indentation, and paragraph spacing. Settings autosave with the book
and travel in full backups and recovery downloads.

These preferences affect only the writing surface. They do not change manuscript
content, reader settings, or print layout. Formatting records zero net growth;
preference changes create no writing activity. Failed saves preserve formatting
and preferences for retry.

**Make quotes and dashes typographic as you type**, also under Writing
preferences, is off until you turn it on. Then a straight `"` or `'` becomes
a curly opening or closing quote (or an apostrophe inside a word), and two
hyphens become an em dash (—). Press Backspace straight after one to put back
what you typed. Pasted text is left as it is. The choice is kept on this
device only, for every book, and never changes text you have already written.

### Write in focus mode

Choose **Focus mode** at the end of the save bar, or press Ctrl+Shift+F
(⌘⇧F on a Mac), to hide everything but the chapter title, the text, and the
save status with its word count. The formatting buttons are hidden, but their
keyboard shortcuts still work. **Leave focus mode**, in the same place, or the
same keys bring the rest back. If a save fails, the whole save bar returns
with Retry save and Download recovery copy. A read-only tab still shows its
notice. Clicking a marked passage leaves focus mode to show its note.

Focus mode is remembered on this device, for every book, until you leave it.
It is not part of the book or its backups.

## Add pictures

Pictures sit between paragraphs. **Insert picture…** accepts JPEG, PNG, or WebP
files up to 20 MiB. Files stay in this browser, and a smaller display copy is made
locally. A failed or interrupted upload leaves the chapter unchanged.

Each picture needs alt text or must be marked decorative. It can have a caption,
which counts as manuscript words, and a small, medium, or full-text width.
**Insert picture placeholder** reserves a place with a description visible only
while writing.

Select a picture in the editor or in **Pictures in this chapter** to edit it,
replace its file, or remove it. Move it with **Move up/down** or Alt+Up/Alt+Down.
Notes attached to a picture follow it when it moves. Removing the picture
detaches its notes rather than deleting them.

After a JSON transfer, pictures show as “not included.” Select each one and choose
**Reattach picture file…** in the Pictures panel to restore its file while keeping
its place, caption, description, and notes. See the
[recovery checklist](recovery-checklist.md#pictures-are-missing) for missing or
damaged files.

## Keep private notes

Use **Add chapter note** in the private notes panel for plain-text authoring
material beside a chapter. Titles are optional. Notes autosave with the book,
are included in full backups and draft recovery downloads, and stay outside
manuscript word counts, the reader, and PDFs.

Failed saves retain edits until **Retry save** succeeds. **Undo last note
removal** restores a removed note during the current session; that undo history
ends when the page closes. Older saved books and full backups from schema
version 1 remain readable; older saved books may require an explicit upgrade
before editing.

### Attach a note to a passage

Select chapter text and choose **Add note to selected passage**. The attachment
follows the passage as you type, split, merge, format, undo, and redo.
**Go to passage** selects the attached text.

In the chapter text, passages with notes have a light green tint and a dotted
underline. Click one to show its note, or put the cursor in it and press
Ctrl+Alt+M (⌘⌥M on a Mac) to show the note and move to it. The marks appear only
while writing, never in the reader, the PDF or your saved book. On wider screens
the notes stay beside the text as you scroll, so the passage stays in view while
you write its note.

Partial deletion shortens the attachment. If the whole passage disappears, the
note stays in the panel as **detached**, keeping its body and the last passage
text and context. The app does not move it to a guessed location. Select new text
and choose **Attach to selected passage** to reattach it.

Attachments and their excerpts remain private and travel with chapter trash,
full backups, and recovery downloads.

## Explore ideas

Choose **Planning** in the writing header to open the book's Planning page,
with the idea board and then mind maps. **Back to writing** returns you to the
chapter, with its text and undo history as you left them. A reload keeps you
on Planning. Opening **Citations and references** closes Planning, and the
other way round.

The idea board and mind maps are separate planning tools. Their text never
counts as manuscript words or appears in the reader or PDF. Both save with your
book, work offline once prepared, and are included in full backups, book
transfers, and recovery copies. Tabs without editing control show them read-only;
failed saves keep typed text for retry.

### Idea board

Use the **Idea board** to collect characters, places, scenes, and loose ideas as
cards. Give each card a type, title, and text. Select it on the board or in
**List view** to edit it, link it to chapters, or remove it.

- Drag cards to arrange them, or use **Position on the board** and the step
  buttons to move a selected card by keyboard.
- Use **Move earlier/later in list** to set list order.
- Connect cards with **From card**, **To card**, and an optional label. Cycles
  and several connections between the same cards are allowed. **Connections**
  appears once the board has two cards.
- Use **List view** for descriptions of each card's text, chapters, and connections.

Chapter links follow renamed or reordered chapters. Links to removed chapters
show as unavailable and work again after restoration.

Removed cards and connections wait in **Board trash**, which appears once
something is in it. Restoring a card brings
back connections removed with it. A connection removed on its own stays removed
until you restore it separately.

### Mind maps

Use **Mind maps** to create separate named maps, each growing from a central
topic. Enter **New map name** and **Central topic** to create one; use
**Open mind map** to return to it. Maps can be renamed or removed.

Select a node on the map or in **Outline view** to add child or sibling branches,
edit its title and notes, link it to chapters, collapse its branch, or remove it
with everything below it. Mind-map nodes are independent of idea-board cards.

Drag a branch onto another node to move it there; Escape cancels. A branch cannot
move inside itself. Drag the background or use pan and zoom buttons to look
around. The map remembers its view and collapsed branches.

In **Outline view**, use:

| Key or control        | Action                                                |
| --------------------- | ----------------------------------------------------- |
| Arrow keys            | Move through the tree and expand or collapse branches |
| Alt + arrow key       | Move the selected branch up, down, in, or out         |
| Delete                | Remove the selected branch                            |
| Enter                 | Edit the selected node                                |
| **Move branch under** | Move a branch under another node                      |

Removed branches and maps wait in **Map trash**, including nodes, order, chapter
links, and layout. If a removed branch's parent was removed later, restore the
parent first.

## Read your book

Choose **Read book** on the writing page, or open `/reader.html`. Chapters appear
in manuscript order as scrolling pages with headings, emphasis, quotations,
scene breaks, pictures, and captions. Private notes, starting guidance, statuses,
act groups, and placeholders stay out of the reader.

Footnotes and citations appear as numbers or symbols, as you chose for the book.
Click one, or move to it with Tab and press Enter, to read the footnote or the
source's details. Choose **Back to the text** or press Escape to return to the
same place, with that marker focused. Sources you have not cited stay out of
the reader. Details come from the saved book, so they show offline; a web
address opens only if you follow its link. If the marker you are reading is
removed in another tab, the reader closes it, says so, and keeps your place.

Use **Contents** or the previous/next chapter buttons to navigate. Contents is a
drawer on phones and tablets and a side list on wider screens. **Reading settings**
changes font, text size, line spacing, line length, and paragraph spacing without
affecting your text, writing surface, or print layout.

The reader remembers your chapter and passage by content rather than screen
position. If the text changes, it returns to the nearest surviving passage.
Reader settings and your place travel in full backups and book transfers.

A picture left out by a transfer shows only its caption. A stored picture with
a missing or damaged file shows recovery instructions. Reading works offline
once prepared and never takes editing control.

### Preview a beta reading round

Choose **Share with beta readers** in the reader, or **Beta Reading** on the
writing page, to prepare a beta reading round. Name the round, then share the
**Whole manuscript** or **Choose chapters**. Tick single chapters, or pick
**From** and **To** and choose **Add these chapters** for a range. Choices
combine, and a chapter is never included twice.

A whole-manuscript round includes chapters you add later. Chosen chapters
stay chosen when you reorder the book, and a chapter you insert between them
is not added. If a chosen chapter goes to the trash, the page says it will not
be shared. Restore it and it is chosen again.

The **Preview** shows exactly what readers would receive: the chosen
chapters' text, formatting, pictures, captions, footnotes and cited sources.
Private notes, placeholders, uncited sources, brainstorming, goals and history
are left out. A picture whose file is missing or damaged is flagged. New
rounds start with private feedback and PDFs turned off.

Preparing, previewing and **Cancel** never upload anything, change your book
or take editing control. They work offline. The round is not saved: Cancel or
leaving the page discards it.

### Publish and close a beta reading round

Publishing needs a copy of the app connected to the pilot's sharing service,
with sharing enabled for the book. Without one, the page only previews. Choose
**Review and publish…** to see the round's name, chapters, readers and
permissions before anything is uploaded. **Back to editing** sends nothing.
**Publish round** uploads exactly that copy. If your book changed after you
reviewed it, nothing is uploaded and the page asks you to confirm the new copy
first. Each round needs its own name.

**Your rounds** lists every round of the book. Several can run at once, each
with its own copy. **View published copy** shows a round exactly as the
service holds it. Later writing, reordering, removed chapters and picture
changes never alter it. If an upload breaks, readers see nothing. Choose
**Publish round** again to finish it, or after a reload **Discard unfinished
upload**.

**Close round…** explains what closing ends before you confirm. Readers lose
all access, including withdrawing feedback they sent. You keep the round's
record and can still view its copy. Your book and other rounds don't change.

### Set a closing date or reopen a round

When you prepare a round, you can give it a **Closing date**. Leave it empty
to keep the round open until you close it. The date and time are in your
time zone, which the page names. Readers see the deadline in their own time
zone. At that moment the round closes by itself, whether or not you are
online, and readers lose all access, including withdrawing feedback.
Closing the round yourself ends access at any time, with or without a date.

On an open round, **Change closing date…** moves the deadline or, with the
field cleared, removes it. On a closed round, including one closed by its
date, **Reopen round…** gives your invited readers access again with the
same links, with an optional new closing date. The copy and invitations are
kept. If you changed the round in another window meanwhile, nothing changes
and the dashboard shows its current state, so you can check it and try
again.

### Invite a reader

Under **Your rounds**, choose **Invite reader…** on an open round. Enter
the reader's name and choose **Create personal link**. Use **Copy link**
and send it privately to that reader. Copy it before closing the dialog.
The dashboard keeps an invitation count and cannot show the link again.

Anyone with the link can act as that reader, including reading private
conversations, submitting feedback and withdrawing it when those features
are available. Closing the round cuts off every reader's access. It cannot
retrieve copies someone already saved.

### Invite a group with a general link

Choose **General link…** on an open round. Set the **Reader limit** and
**Entry method**, then choose **Create general link**. Copy it before you
close the window. **Immediate entry** lets anyone with the link join while
there are places left. **Manual approval** lets you decide who joins.
You can also invite individual readers with personal links. They use none
of the general link's places.

Open **General link…** again to change the limit, pause new invitations or
resume them. If the link gets into the wrong hands, select **Replace
general link** and copy the new one. The old link stops admitting new
readers. Anyone already admitted can still return in the same browser.
Replacing a paused link keeps it paused. Close the round to end all access.

### Decide who can join

Choose **Access requests…** on the round. Use **Refresh list** to check
for new requests. Names are self-reported and may repeat. Check the
introduction and request time before choosing **Approve** or **Decline**.
Decisions are final. If a save is interrupted, refresh the list or retry
the same decision.

Approving takes one place. If the round is full, raise the limit under
**General link…** and choose **Save settings**. You can review pending
requests in a closed round. Reopen it before deciding.
Pausing or replacing a link or changing the entry method
leaves existing requests for you to decide.

### Join through a general link

If the author requires approval, enter your name and an optional
introduction. Choose **Review request** to see what the author will
receive. You can edit it before choosing **Send request**. Keep the
original link and open it in the same browser to check the decision.
You can start reading once approved. A pending or declined request
gives no access to the book.

For immediate entry, optionally enter a display name and choose **Join round**.
You get a pseudonym such as **Reader 1**. Reopen the link in the same
browser to return without using another place. Use your own browser profile
on a shared device, since anyone with that profile and link can return as you.

Clearing site data or using a different browser creates a new identity
when you join again. Entering the same name cannot recover your old
history, drafts or conversations. If invitations are paused or the round
is full, ask the author before trying again.

### Read a personal invitation

Open the original link on any device. Check the name and privacy information,
then choose **Start reading** or **Continue reading**. No sign-in is needed.
Use **Contents**, the chapter buttons or the left and right arrow keys to
change chapters. Select a footnote or citation to read it and press Escape
to return. **Reading settings** and your place stay in this browser.
**Privacy & sharing** explains what the author can see and when the round
closes, in your time zone. When it closes, the page stops showing the book.

The page removes the secret from the address bar. Keep the original link
to come back, including after a reload. If you lose your connection, keep
the tab open to read the loaded chapter. The page checks the invitation
again when you reconnect. Choose **Check access again** to retry manually.

### Read fixed pages

Choose **Fixed pages** to read the PDF for your print layout, including enabled
front matter. **Download PDF** downloads the same artifact shown in the viewer.
Use Contents, Previous/Next page, or Page Up/Down while the PDF has focus.
Fit width and Zoom work on phones and desktops without changing page breaks.

**Scrolling reading** returns to the nearest passage. Layout changes regenerate
pages and resolve your place by chapter and passage. A paragraph spanning pages
may return to its beginning after regeneration. PDF failures leave scrolling
reading and writing available. Fixed pages work offline once preparation finishes.

## Make a PDF

Choose **Print and PDF** on the writing page, or open `/print.html`. Set trim
size, font (Noto Serif or Noto Sans), text size, line spacing, margins, first-line
indent, paragraph spacing, and picture widths. The recommended 6×9-inch layout
is the starting point; **Use the recommended layout** returns to it.

Print settings affect only the PDF, never your text or writing and reading
settings. They are included in full backups and book transfers.

The app generates the PDF on your computer a second after the saved book or
layout changes. You can keep writing in another tab. The print page shows
progress, total pages, and each chapter's page range, with controls to cancel or
retry. Printing works offline once prepared.

**Download PDF** is offered only for a PDF of the current saved book. If the book
has changed since the last PDF, the earlier PDF is offered separately and labeled
with the saved revision it came from.

### Front matter and chapter breaks

Under **Front matter**, enable a title page, a contents, or both. Contents lists
and links to each chapter's starting page and continues onto more pages for long
books. Page numbering starts at the first PDF page; the title page displays no
number. Every chapter starts on a new page, even if it contains only a title.

Private notes, starting guidance, statuses, placeholders, and picture filenames
never appear in the PDF. Pictures left out of a transfer print only their captions.
Missing or damaged stored picture files stop generation with instructions to fix them.

### Footnotes and citations in the PDF

Markers print as raised numbers or symbols, as you chose for the book. Each
marker's footnote text, or its cited source's details, prints at the foot of the
same page below a short rule, so a source cited twice prints twice. The text
moves to make room. An entry too long for its page ends with "(continued on the
next page)" and carries on under "(continued)". In fixed pages or a PDF viewer,
select a marker to jump to its entry, and select the entry's label to return to
that marker. Changing a footnote, a cited source or the marker style makes a new
PDF. If a reference points to a source that is no longer among your citations,
no PDF is made. The print page names the chapter so you can choose a source
or remove the reference. If the entries keep moving between pages, the print
page suggests changing text size, line spacing or page size.

### PDF limitations

Current PDFs are untagged and do not claim PDF/UA or screen-reader conformance.
The bundled fonts cover tested Latin, Greek, and Cyrillic characters. Unsupported
glyphs stop generation with an error. See the
[release verification](reviews/ticket-28.md) for measured limits.

## Track progress and goals

Choose **Writing progress** on the writing page, or open `/progress.html`, for
saved manuscript words, each chapter's count, status and optional target, and
daily net growth. Unsaved or failed edits appear after they save successfully.
Progress works without a goal and offline once prepared. It does not estimate
streaks or finish dates.

Daily growth can be negative. The chart and equivalent tables distinguish text
changes from chapter removal and restoration adjustments. Chapter history keeps
the name recorded at the time, including for removed chapters. Dates use the
book's fixed reporting timezone, including delayed saves across midnight.

Counts include manuscript text, headings, quotations, and picture captions.
They exclude titles, notes, placeholders, and descriptions. The exact
[word-count rules](development.md#word-count-rules) are documented for developers.

### Set a writing goal

Under **Book details → Writing goal**, set a positive target word count and
inclusive start/end dates. The goal saves as you type, like the book's title and
author above it. Entries that cannot be saved yet, such as an end date before the
start, wait in the form: the save bar shows **Unsaved** and names the form, with
a button that takes you there, until you fix them or choose **Discard goal
changes**. **Remove writing goal** removes the goal; emptying its fields never
does.

Today's suggestion stays steady while you write and adapts the next day in the
book's reporting timezone. Changing the goal, or choosing **Recalculate daily
target**, recalculates today's suggestion from the current manuscript.

Check **Show today’s words above the chapter text** to see a quiet line between
the chapter title and the text, such as “60 words today · 1,607 left today”.
Today's words are net of deletions, as on Writing progress, and include
unsaved changes. What is left is measured against today's suggested target,
from the words the manuscript had when that target was set. Without a goal the
line shows only today's words. The line stays in focus mode, and the choice
is remembered on this device only.

Progress shows upcoming, complete, and overdue goals and links to the controls.
Writing without a goal still records activity. Chapter targets and statuses
remain independent. Goals and their same-day suggestions survive full backups,
JSON transfers, and offline reopening.

### Check estimated print pages

**Estimated print pages** shows each chapter's pages, enabled front matter, and
the total from the PDF of your print layout. It says “Calculating” until the
first PDF is ready; it does not guess from word counts.

After the book or layout changes, earlier counts stay visible but are marked
out of date until the new PDF is ready. If generation fails, the page explains
why and keeps word counts and writing available. Follow its link to adjust the
print layout.

## Saving and editing control

The writing screen shows **Unsaved**, **Saving**, **Saved**, and **Save failed**.
**Saved** means the latest text and its dated word-count activity committed
together. Closing after **Saved** and reopening the same browser profile at the
same origin restores the committed chapter.

Failed saves retain the latest text. Keep the tab open and choose **Retry save**
or **Download recovery copy**. Internal navigation offers **Stay**, **Save and
continue**, or **Download draft and continue**. Recovery and navigation controls
remain reachable if the editor's presentation fails. Browser unload warnings
are best effort: unsaved in-memory writing cannot be guaranteed to survive every
crash or forced shutdown.

One tab at a time can edit each novel. Other tabs showing that novel are
read-only and refresh saved text. Different novels can be edited at the same
time. To move editing to another tab, choose **Take editing control** there,
then **Write in this tab**; the first tab becomes read-only. While another tab
has the novel open, the editing tab also offers **Release editing control**.
With one tab open it is not shown: the **Bookshelf** link hands control back
when you leave.

Ownership and revision checks in each save prevent stale tabs from overwriting
newer writing, even if notifications are missed. Conflicts show the saved chapter
and losing draft separately. Download the draft before explicitly continuing
with the saved version; there is no automatic merge. Follow the
[recovery checklist](recovery-checklist.md) for failed saves or conflicts.

## Backups, transfers, and recovery

**Keep full backups outside the browser.** Browser data can be cleared, and local
restore points and persistent storage are not external backups.

| Copy                              | What it is for                                                           | Important limit                                                    |
| --------------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------ |
| Full backup (`.novelway`)         | Restore the complete saved book or move it between browsers or computers | Keep and check the downloaded file outside the browser             |
| Book transfer (`.json`)           | Continue the book elsewhere without picture files                        | Picture positions and details remain, but files must be reattached |
| Draft recovery download (`.json`) | Preserve the latest in-memory draft after a failed save or conflict      | Importing draft recovery JSON is not currently supported           |
| Restore point                     | Recover an earlier book or chapter state within this browser             | Can be lost with browser data                                      |
| Storage diagnostic                | Preserve a read-only diagnostic copy when the database cannot open       | Includes picture bytes but is not an importable full backup        |

### Import a novel or a separate copy

On **My Novels**, choose **Import novel** and select a full backup or JSON
transfer. Check the title, chapter count and picture information, then choose
**Add novel**. If the book is already here, open the existing novel or choose
**Import as a separate copy**. The new copy gets its own edits, restore points
and settings. Search for “imported copy” to find it. If the original is in
Trash, restoring it returns its existing history.

Keep the file until you have opened the new card and checked the contents.
After an interruption, check the shelf before trying again. Import also works
offline once the app is prepared.

### Download or restore a full backup

Wait for **Saved**, then choose **Back up this book**. Keep the downloaded
file outside the browser. Requesting a download does not prove it was durably
stored; keep and check the external copy.

Downloads are named after the book and its writing day, such as
`Harbour Story 2026-12-30.novelway` for a full backup and
`Harbour Story 2026-12-30 recovery.json` for a recovery copy. Characters that
file names can't hold are replaced, and a book with no usable title is saved
as `the-novel-way`.

When the book has changed and a day has passed since its last full backup
request, the save bar says **Backup due**. **Go to backup** takes you to
**Back up this book**.

**Back up this book** is the only backup on the page. Files for moving a book
to another computer, the transfer backup check and legacy recovery sit below
it, under **More download options**. Open it when you need one of them.

To replace an existing novel, open that novel and use **Choose full backup**
under **Book backup**. Check the preview before confirming. To keep both
novels on the shelf, use **Import novel** instead. Backups can move supported data
between Chrome and Firefox. They preserve chapters, act groups, formatting,
private notes, pictures, book details, goals, preferences, brainstorming,
identities, reporting timezone, activity, trash, and retained restore points,
plus reader settings and place and print layout.

Restore pins the previous saved book and stages the incoming package before an
atomic replacement. Interrupted candidates and retained copies can be reviewed
under **Book backup**. Corrupt, unsupported, oversized, or incomplete packages
leave the current book intact.

Full backups include picture files used by the book, trash, and retained recovery
copies, and verify picture hashes on restore. Package limits are 256 MiB
compressed, 384 MiB expanded, and 4,096 ZIP entries. History is never silently
pruned to fit.

### Transfer a book without picture files

Open **More download options** under **Book backup**. Under **Book transfer**,
choose **Export JSON**. The file includes chapters,
formatting, notes, writing history, goals, preferences, brainstorming, trash,
and retained recovery copies. Picture positions, captions, descriptions, and
notes remain, but picture files are excluded.

On **My Novels**, choose **Import novel** to add the transfer. **Import JSON**
inside an existing book goes through **Transfer backup check** and requires a
checked full backup first. Imported history is not counted as new writing.
Reattach picture files in the Pictures panel when needed. Keep full backups to
preserve the files themselves.

### Start another book

Return to **Bookshelf** and choose **Start New Novel**. Each novel keeps
its own chapters, notes, pictures, settings, history and editing control.
You can edit different novels in separate tabs. Only one tab can edit a
particular novel at a time. Opening a novel moves it to the front of the
shelf and resumes its last edited chapter, independently of reader position.
If that chapter is gone, the first remaining chapter opens. With no chapters,
create or restore one.

### Recover a draft or manage storage

Recovery downloads include the latest in-memory chapter, identities, versions,
reporting timezone, and activity. Unsupported stored content opens in recovery
mode with its original payload available to download. Recovery JSON is distinct
from an importable book transfer.

Under **Storage and cleanup**, check the browser's capacity estimate and request
**Persistent storage** when supported. Denial leaves writing available. If space
runs out, the unsaved draft remains available for retry or recovery download;
cleanup requires an explicit choice.

For removed material, restore points, storage diagnostics, or older saved books
that require **Upgrade saved book**, use the
[recovery checklist](recovery-checklist.md). Upgrades verify a pinned safety copy
and stage the converted book before activation. Interrupted upgrades leave the
original read-only and do not repeat on launch; review staged copies under
**Book backup** or retry explicitly. Newer unknown data needs a compatible app.
Keep browser data intact until recovery is complete.

## Work offline and install updates

Using a production build, open `/` online over HTTPS or localhost and
wait for **Ready to reopen offline on this device**. The app automatically
prepares bundled routes, fonts, dependencies, and worker resources. You can then
close and reopen, write, save, read, generate PDFs, and use local backups without
a connection. Development mode does not install a service worker.

If preparation fails, reconnect, check storage space and permissions, and choose
**Prepare offline use**. Preparation does not change the book. The first visit
requires a connection. If essential cached files or site data are removed,
reconnect to load the app again. If essential HTML or JavaScript is missing while
the worker remains installed, an independent recovery page offers retry instructions.

Updates wait until existing app tabs close and check stored-version compatibility
before replacing caches. Save your writing, close all app tabs, and reopen to use
an available update. No update forces a reload.

Use the same origin: scheme, host, and port. To move to a different address,
browser, or computer, download a full backup in the old location, restore and
check it in the new one, and keep the old profile until the new copy is checked.
See [Moving to another browser, computer or host](recovery-checklist.md#moving-to-another-browser-computer-or-host).
