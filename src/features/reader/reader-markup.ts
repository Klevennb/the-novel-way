/** Author-facing messages; none of them contain manuscript text. */
export const readerMessages = {
  noBookTitle: "No book yet",
  noBook:
    "There is no book in this browser yet. Open the writing page to start one, or restore a backup there.",
  noChaptersTitle: "This book has no chapters yet",
  noChapters:
    "Add a chapter on the writing page, or restore one from the trash, and it will appear here.",
  recoveryTitle: "This book cannot be shown here",
  recovery:
    "This version of the app cannot read the stored book. It has been preserved. Open the writing page to download a recovery copy.",
  failedTitle: "Could not open your book",
  failed:
    "The selected book could not be opened. Stored data is preserved. Check the book link and browser storage permissions, then retry.",
  saveFailed:
    "Your reading place and settings could not be saved in this browser. Reading continues; they will be saved again when you next scroll or change a setting.",
  unreadable:
    "Your saved reading settings could not be read, so the defaults are in use. Changing a setting or scrolling saves new ones.",
} as const;

/** The reader's static structure; all book content is added as text. */
export const readerMarkup = `<header class="reader-bar">
  <a class="bookshelf-link" href="/">Bookshelf</a>
  <button type="button" id="reader-contents-toggle" hidden>Contents</button>
  <p id="reader-book-title" class="reader-book-title"></p>
  <button type="button" id="reader-settings-toggle" aria-haspopup="dialog">Reading settings</button>
  <a href="/beta-reading.html?from=reader" class="reader-share-link">Share with beta readers</a>
  <a href="/writing.html" class="reader-write-link">Write</a>
</header>
<div class="reader-layout">
  <nav class="reader-sidebar" aria-label="Contents"><h2>Contents</h2><ol class="reader-contents"></ol></nav>
  <main class="reader-main">
    <p id="reader-save-status" role="status" class="reader-notice"></p>
    <p id="reader-marker-notice" role="status" class="reader-notice"></p>
    <section id="reader-message" aria-live="polite"><h2>Opening your book…</h2><p></p><button type="button" id="reader-retry" hidden>Retry opening</button></section>
    <article id="reader-chapter" hidden aria-labelledby="reader-chapter-title">
      <h2 id="reader-chapter-title" tabindex="-1"></h2>
      <p id="reader-problems" role="alert" class="reader-problems" hidden></p>
      <div class="reader-text"></div>
      <p id="reader-empty-chapter" class="reader-empty-chapter" hidden>This chapter has no text yet.</p>
      <nav class="reader-chapter-nav" aria-label="Chapter navigation">
        <button type="button" id="reader-previous" hidden></button>
        <button type="button" id="reader-next" hidden></button>
      </nav>
    </article>
  </main>
</div>
<dialog id="reader-drawer" class="reader-drawer"></dialog>
<dialog id="reader-settings" class="reader-settings"></dialog>
<dialog id="reader-marker" class="reader-marker-dialog"></dialog>`;
