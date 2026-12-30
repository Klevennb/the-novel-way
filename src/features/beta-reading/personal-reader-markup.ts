import { LINK_WARNING } from "./invitation-view";
import { deadlineInZone } from "./round-deadline-field";
import type { ReaderAccess } from "./sharing-contract";

export const GENERAL_PRIVACY =
  "Use this browser to return. Anyone using this browser profile with the link can return as you. Using another browser or clearing browser data creates a new identity. A matching display name never gives access to another reader's history, drafts or conversations.";

export const personalReaderMarkup = `<header class="reader-bar">
  <button id="contents" hidden>Contents</button>
  <button id="settings" aria-haspopup="dialog" hidden>Reading settings</button>
  <button id="privacy" aria-haspopup="dialog" hidden>Privacy &amp; sharing</button>
  <div class="connection"><span role="status">Checking your invitation…</span>
    <button id="retry" hidden>Check access again</button></div>
</header>
<main class="reader-main">
  <section class="welcome" hidden>
    <p class="round-name"></p>
    <h1></h1>
    <div class="disclosure"></div>
    <button id="start">Start reading</button>
  </section>
  <p class="reader-notice" id="save" role="status"></p>
  <p class="reader-notice" id="marker-status" role="status"></p>
  <article id="reader-chapter" hidden aria-labelledby="reader-chapter-title">
    <p class="chapter-info"></p>
    <h2 id="reader-chapter-title" tabindex="-1"></h2>
    <div class="reader-text"></div>
    <p class="reader-empty-chapter" hidden>This chapter has no text yet.</p>
    <nav class="reader-chapter-nav" aria-label="Chapter navigation">
      <button id="reader-previous">Previous chapter</button>
      <button id="reader-next">Next chapter</button>
    </nav>
  </article>
</main>
<dialog id="reader-drawer" class="reader-drawer"></dialog>
<dialog id="reader-settings" class="reader-settings"></dialog>
<dialog id="reader-marker" class="reader-marker-dialog"></dialog>
<dialog id="reader-privacy" class="reader-settings" aria-labelledby="privacy-title">
  <h2 id="privacy-title">Privacy &amp; sharing</h2>
  <form method="dialog"><button>Back to reading</button></form>
</dialog>`;

export function readerControls(root: HTMLElement) {
  return <T extends HTMLElement = HTMLElement>(selector: string): T => {
    const node = root.querySelector<T>(selector);
    if (!node) throw new Error(`Missing reader control ${selector}`);
    return node;
  };
}

/** The same disclosure before reading and throughout the round. */
export function showPrivacy(root: HTMLElement, access: ReaderAccess) {
  const closing = access.closesAt
    ? `<b>Closes ${deadlineInZone(access.closesAt)}</b>, shown in your time zone.`
    : "No closing date is set.";
  for (const panel of root.querySelectorAll(".disclosure")) {
    panel.innerHTML = `${access.approved ? "<p>Access request approved. You can start reading.</p>" : ""}<p><strong></strong></p>
      <p>${access.pseudonym ? GENERAL_PRIVACY : LINK_WARNING + " Use your original link to return on any device."}</p>
      <p><b>Progress private.</b> Your place and settings stay in this browser. Your reading progress is not reported to the author.</p>
      <p>${closing} The author can also close the round at any time, extend it or reopen it. Once it closes, you can no longer read or withdraw feedback.</p>
      <p>Withdrawal cannot take back screenshots, saved copies, notes or downloaded backups. Service administrators could technically read shared material.</p>`;
    const name = panel.querySelector("strong");
    const alias =
      access.pseudonym && access.name !== access.pseudonym
        ? ` · ${access.pseudonym}`
        : "";
    if (name) name.textContent = `Reading as ${access.name}${alias}`;
  }
}
