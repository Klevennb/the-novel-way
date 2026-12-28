import type { RoundSummary } from "./prepared-round";

/** Author-facing messages; none of them contain manuscript text. */
export const roundMessages = {
  noBookTitle: "No book to share",
  noBook:
    "There is no book in this browser yet. Open the writing page to start one, or restore a backup there.",
  emptyTitle: "Nothing to share yet",
  empty:
    "This book has no chapters. Add a chapter on the writing page, or restore one from the trash, and you can prepare a round here.",
  recoveryTitle: "This book cannot be prepared for sharing",
  recovery:
    "This version of the app cannot read the stored book. It has been preserved. Open the writing page to download a recovery copy.",
  failedTitle: "Could not open your book",
  failed:
    "The selected book could not be opened. Stored data is preserved. Check the book link and browser storage permissions, then retry.",
  noSelection: "Choose at least one chapter to preview what readers receive.",
} as const;

const plural = (count: number, one: string, many = `${one}s`) =>
  `${count} ${count === 1 ? one : many}`;

export function absentMessage(count: number): string {
  if (!count) return "";
  return `${plural(count, "chosen chapter")} ${count === 1 ? "is" : "are"} no longer in the manuscript and will not be shared. Restoring ${count === 1 ? "it" : "them"} from the trash chooses ${count === 1 ? "it" : "them"} again.`;
}

export function unavailableMessage(count: number): string {
  if (!count) return "";
  return `${plural(count, "picture")} in this selection cannot be shown because ${count === 1 ? "its file is" : "their files are"} missing or damaged in this browser. Readers would not receive ${count === 1 ? "it" : "them"}. Restore a full backup that contains ${count === 1 ? "it" : "them"}, or replace ${count === 1 ? "it" : "them"} on the writing page.`;
}

/** One sentence describing the prepared copy, omitting empty parts. */
export function summaryMessage(counts: RoundSummary): string {
  const parts = [
    plural(counts.chapters, "chapter"),
    plural(counts.words, "word"),
    counts.pictures ? plural(counts.pictures, "picture") : "",
    counts.captionsOnly
      ? plural(
          counts.captionsOnly,
          "caption without its picture",
          "captions without their pictures",
        )
      : "",
    counts.footnotes ? plural(counts.footnotes, "footnote") : "",
    counts.sources ? plural(counts.sources, "cited source") : "",
  ].filter(Boolean);
  return `Readers would receive ${parts.join(", ")}.`;
}

/**
 * A prepared copy's contents and one chapter, with IDs under `prefix` so the
 * local preview and a published copy can be shown on one page.
 */
export const previewBody = (prefix: string, contentsLabel: string) =>
  `<p id="${prefix}-summary" class="round-summary" aria-live="polite"></p>
      <p id="${prefix}-absent" class="round-notice"></p>
      <p id="${prefix}-unavailable" role="alert" hidden></p>
      <nav class="round-preview-contents" aria-label="${contentsLabel}" hidden><ol></ol></nav>
      <article id="${prefix}-chapter" class="round-chapter" aria-labelledby="${prefix}-chapter-title" hidden>
        <h3 id="${prefix}-chapter-title" tabindex="-1"></h3>
        <p id="${prefix}-chapter-problems" role="alert" hidden></p>
        <div class="round-text"></div>
        <p id="${prefix}-chapter-empty" hidden>This chapter has no text yet.</p>
        <section class="round-markers" aria-labelledby="${prefix}-markers-title" hidden>
          <h4 id="${prefix}-markers-title">Footnotes and sources in this chapter</h4>
          <ol></ol>
        </section>
      </article>`;

/** The workflow's static structure; all book content is added as text. */
export const roundMarkup = `<header class="round-bar">
  <a class="bookshelf-link" href="/">Bookshelf</a>
  <p class="round-book-title"></p>
  <nav aria-label="Book"><a href="/reader.html">Read book</a> <a href="/writing.html">Write</a></nav>
</header>
<main class="round-main">
  <h1>Beta Reading</h1>
  <p class="round-intro">Prepare a beta reading round and preview exactly what readers would receive. Everything here stays in this browser: choosing, previewing or cancelling never uploads anything or changes your book.</p>
  <section id="round-message" aria-live="polite"><h2>Opening your book…</h2><p></p><a href="/writing.html" hidden>Open the writing page</a><button type="button" id="round-retry" hidden>Retry opening</button></section>
  <div id="round-workflow" hidden>
    <form id="round-form" novalidate>
      <h2>New round</h2>
      <p class="round-field">
        <label for="round-name">Round name</label>
        <input id="round-name" name="name" autocomplete="off" aria-describedby="round-name-error" />
        <span id="round-name-error" class="round-error" hidden></span>
      </p>
      <fieldset id="round-selection">
        <legend>Chapters to share</legend>
      </fieldset>
      <section class="round-defaults" aria-labelledby="round-defaults-title">
        <h3 id="round-defaults-title">Reader settings</h3>
        <dl>
          <dt>Feedback</dt>
          <dd>Private: only you and each reader see that reader's responses.</dd>
          <dt>PDF</dt>
          <dd>Disabled: readers scroll through chapters. Fixed pages and PDF downloads are off.</dd>
        </dl>
      </section>
      <p class="round-field" id="round-closes-field" hidden>
        <label for="round-closes">Closing date</label>
        <input id="round-closes" type="datetime-local" aria-describedby="round-closes-help round-closes-error" />
        <span id="round-closes-help" class="round-help"></span>
        <span id="round-closes-error" class="round-error" hidden></span>
      </p>
      <p class="round-local">Sharing is not available in this browser yet. This preview is prepared locally and nothing has been sent.</p>
      <p class="round-actions"><button type="button" id="round-review" hidden>Review and publish…</button> <button type="button" id="round-cancel">Cancel</button></p>
      <p id="round-publish-status" class="sharing-status" role="status" aria-live="polite" tabindex="-1"></p>
      <section id="round-confirm" class="round-confirm" aria-labelledby="round-confirm-title" hidden>
        <h3 id="round-confirm-title" tabindex="-1">Confirm what you're publishing</h3>
        <p>Nothing has been uploaded yet. Publishing sends exactly the copy described here to the sharing service. Later changes to your book don't change it.</p>
        <dl>
          <dt>Round</dt><dd id="round-confirm-name"></dd>
          <dt>Copy</dt><dd id="round-confirm-copy"></dd>
          <dt>Chapters</dt><dd><ol id="round-confirm-chapters"></ol></dd>
          <dt>Closes</dt><dd id="round-confirm-closes"></dd>
          <dt>Readers</dt><dd>None yet. Nobody can read this round until you invite readers.</dd>
          <dt>Permissions</dt><dd>Readers can only read: they can't change your copy. Feedback is private, so only you and each reader see that reader's responses. PDFs are disabled, so readers scroll through chapters with no fixed pages or downloads.</dd>
        </dl>
        <p class="round-actions"><button type="button" id="round-publish-button">Publish round</button> <button type="button" id="round-confirm-back">Back to editing</button></p>
      </section>
    </form>
    <section id="sharing-access" class="round-sharing" aria-labelledby="sharing-title" hidden></section>
    <section id="round-dashboard" class="round-dashboard" aria-labelledby="round-dashboard-title" hidden>
      <h2 id="round-dashboard-title">Your rounds</h2>
      <p id="round-dashboard-status" class="sharing-status" role="status" aria-live="polite" tabindex="-1"></p>
      <p id="round-dashboard-empty">This book has no beta reading rounds yet. Prepare one above, then review and publish it.</p>
      <ul id="round-list" class="round-list" hidden></ul>
    </section>
    <section id="round-preview" aria-labelledby="round-preview-title">
      <h2 id="round-preview-title">Preview</h2>
      ${previewBody("round", "Chapters in the preview")}
    </section>
    <section id="published-copy" class="round-published" aria-labelledby="published-title" hidden>
      <h2 id="published-title" tabindex="-1">Published copy</h2>
      <p id="published-about"></p>
      <p id="published-status" class="sharing-status" role="status" aria-live="polite"></p>
      <p><button type="button" id="published-back">Back to your preview</button></p>
      <div id="published-body"></div>
    </section>
  </div>
</main>`;
