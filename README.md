# The Novel Way

A local-first writing app for your novels, from the first idea to a finished manuscript.

Write chapters, keep private notes beside your prose, organize ideas, and read
your work as a book. Your writing stays in your browser, and PDF generation runs
on your computer. Core features work offline after preparation.

**[Stable development baseline v0.1.0](CHANGELOG.md)** targets Chrome and
Firefox. The app runs locally in the browser without accounts or cloud sync.
Public release sign-off still requires the
[Firefox screen-reader check](docs/reviews/bookshelf-release.md#outstanding-manual-check).

## What you can do

In **Book details**, choose **Upload cover** to customize a bookshelf card.
Full backups include the image. JSON transfers remember the omitted file's
details so you can choose a replacement.

Use a card's **⋯** menu to **Move to Trash**. Open **Trash** on My Novels to
restore a novel with all its writing, history, settings and cover. After 30
days in Trash, **Remove permanently** deletes a novel from this browser once
you confirm it.

Use **Import novel** on My Novels to preview a full `.novelway` backup or a
`.json` book transfer offline. JSON keeps picture locations, descriptions,
captions and notes. Reattach each file in Pictures or use a full backup to
include the picture files.
If its book ID is already here, open an existing novel or import a separately
named copy. To replace the contents of a specific novel, open it and use
Restore instead. Keep the file until you see the new card. If interrupted,
check the shelf and select the file again if the card is missing.

- Start with a blank book, a light outline, or a guided three-act outline.
- Write formatted chapters with pictures and private chapter, passage, and picture notes.
- Cite sources and add footnotes that follow the text into the reader and PDF.
- Reorder chapters, track their status, and restore removed chapters from trash.
- Explore characters, places, and scenes on an idea board or in separate mind maps.
- Read scrolling chapters or fixed pages, and export a PDF with your chosen print layout.
- Set a writing goal and track saved word counts, daily growth, and print page counts.
- Save locally, keep restore points, download full backups, and transfer a book to another device.

See the [user guide](docs/user-guide.md) for step-by-step instructions.

## Run it locally

You need **Node.js 22.13 or newer**, npm, and Chrome or Firefox. Installing
dependencies requires an internet connection.

Clone or download this repository, open a terminal in its root directory, and run:

```sh
npm ci
npm run dev
```

Open the localhost URL printed by Vite. **My Novels** lists books by most recent opening; search filters them by title or author as you type. Select **Start New Novel** to add a book without replacing any existing work. Only a title is required. Opening a card resumes its last edited chapter. Use **Bookshelf** to return from
writing, reading, print, or progress. The editor saves pending changes first.

The editor, PDF, and storage demonstrations use disposable sample data at
`/experiments.html`.

Press **Ctrl+C** in the terminal to stop the server.

### Try the production build

```sh
npm run build
npm run preview
```

Open `/` at the preview address. For offline reopening, wait for
**Ready to reopen offline on this device** before disconnecting. Offline
preparation requires HTTPS or localhost and is available in production builds;
the development server does not install a service worker.

Build output goes to `dist/`. See the [development guide](docs/development.md)
for testing commands, build notes, and contribution guidance.

## Keep your writing safe

Autosave shows **Unsaved**, **Saving**, **Saved**, or **Save failed**. Wait for
**Saved** before closing the app. If saving fails, keep the tab open and use
**Retry save** or **Download recovery copy**. The save bar suggests a next step.
After a successful retry, you can keep typing at your place in the chapter.

Undo and redo follow each chapter as you switch. The page remembers the
ten most recently visited inactive chapters. Reloading the page or changing
editing control starts a fresh undo history.

If another tab takes control while you have unsaved changes, compare the
two versions of the chapter under **Your draft needs recovery**. Underlining
shows additions in your draft and strikethrough shows deletions from the
saved chapter. **Copy my draft** copies this chapter’s plain text without
switching versions. If the browser blocks copying, use its Copy command on
the selected draft. Use the recovery download to keep formatting and notes.

**Keep full backups outside the browser.** Choose **Download full backup** and
keep the `.novelway` file, named after the book and the day, somewhere safe.
The save bar says **Backup due** when the book has changed since a backup was
last requested a day or more ago. Browser storage belongs to one browser
profile and one exact address (scheme, host, and port). Clearing site data can
remove your book; persistent storage and restore points do not replace backups.

A **JSON transfer leaves out picture files**. A recovery download preserves an
unsaved draft but cannot currently be imported. Use a full backup to preserve
the complete book and move it between browsers or computers.

Read [Backups, transfers, and recovery](docs/user-guide.md#backups-transfers-and-recovery)
for the differences, or follow the [recovery checklist](docs/recovery-checklist.md)
if something goes wrong.

## Find your way around

| I want to…                                     | Start here                                                |
| ---------------------------------------------- | --------------------------------------------------------- |
| Learn the writing, reading, and planning tools | [User guide](docs/user-guide.md)                          |
| Recover writing or move to another browser     | [Recovery checklist](docs/recovery-checklist.md)          |
| Develop, test, or contribute                   | [Development guide](docs/development.md)                  |
| Understand the system and its boundaries       | [Architecture](ARCHITECTURE.md)                           |
| Understand saved data and migrations           | [Data model and recovery design](docs/data-model.md)      |
| Look up the book's terminology                 | [Domain glossary](GLOSSARY.md)                            |
| Read the product and delivery plan             | [Implementation plan](docs/implementation-plan.md)        |
| Review measured release limits and checks      | [Release verification](docs/reviews/bookshelf-release.md) |

For engineering standards, read [AGENTS.md](AGENTS.md). Technical decisions and
earlier experiment results are linked from the development guide.

## Third-party assets

Bundled Noto Serif and Noto Sans fonts use the SIL Open Font License, included in
[public/fonts/OFL.txt](public/fonts/OFL.txt). Dependencies retain their respective licenses.
