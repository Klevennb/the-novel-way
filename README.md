# The Novel Way

A local-first writing app for one book, from the first idea to a finished manuscript.

Write chapters, keep private notes beside your prose, organize ideas, and read
your work as a book. Your writing stays in your browser, and PDF generation runs
on your computer. Core features work offline after preparation.

**Current status:** first browser release for **Chrome and Firefox**. There are
no accounts, cloud sync, or book library. A Windows app is a future direction;
the current release runs in the browser.

## What you can do

- Start with a blank book, a light outline, or a guided three-act outline.
- Write formatted chapters with pictures and private chapter, passage, and picture notes.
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

Open the localhost URL printed by Vite, then follow **Open the writing app**
or go to `/writing.html` at that address. Choose a starting template, enter your
book details, and begin writing. Use sample text while exploring.

The root page (`/`) contains the original editor, PDF, and storage demonstrations
with disposable sample data. Your book lives in the writing app.

Press **Ctrl+C** in the terminal to stop the server.

### Try the production build

```sh
npm run build
npm run preview
```

Open `/writing.html` at the preview address. For offline reopening, wait for
**Ready to reopen offline on this device** before disconnecting. Offline
preparation requires HTTPS or localhost and is available in production builds;
the development server does not install a service worker.

Build output goes to `dist/`. See the [development guide](docs/development.md)
for testing commands, build notes, and contribution guidance.

## Keep your writing safe

Autosave shows **Unsaved**, **Saving**, **Saved**, or **Save failed**. Wait for
**Saved** before closing the app. If saving fails, keep the tab open and use
**Retry save** or **Download recovery copy**.

**Keep full backups outside the browser.** Choose **Download full backup** and
keep the `.novelway` file somewhere safe. Browser storage belongs to one browser
profile and one exact address (scheme, host, and port). Clearing site data can
remove your book; persistent storage and restore points do not replace backups.

A **JSON transfer leaves out picture files**. A recovery download preserves an
unsaved draft but cannot currently be imported. Use a full backup to preserve
the complete book and move it between browsers or computers.

Read [Backups, transfers, and recovery](docs/user-guide.md#backups-transfers-and-recovery)
for the differences, or follow the [recovery checklist](docs/recovery-checklist.md)
if something goes wrong.

## Find your way around

| I want to…                                     | Start here                                           |
| ---------------------------------------------- | ---------------------------------------------------- |
| Learn the writing, reading, and planning tools | [User guide](docs/user-guide.md)                     |
| Recover writing or move to another browser     | [Recovery checklist](docs/recovery-checklist.md)     |
| Develop, test, or contribute                   | [Development guide](docs/development.md)             |
| Understand the system and its boundaries       | [Architecture](ARCHITECTURE.md)                      |
| Understand saved data and migrations           | [Data model and recovery design](docs/data-model.md) |
| Look up the book's terminology                 | [Domain glossary](GLOSSARY.md)                       |
| Read the product and delivery plan             | [Implementation plan](docs/implementation-plan.md)   |
| Review measured release limits and checks      | [Release verification](docs/reviews/ticket-28.md)    |

For engineering standards, read [AGENTS.md](AGENTS.md). Technical decisions and
earlier experiment results are linked from the development guide.

## Third-party assets

Bundled Noto Serif and Noto Sans fonts use the SIL Open Font License, included in
[public/fonts/OFL.txt](public/fonts/OFL.txt). Dependencies retain their respective licenses.
