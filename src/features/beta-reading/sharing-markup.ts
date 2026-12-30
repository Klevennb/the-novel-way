import type { AccessProblem } from "./sharing-access";

/** What each refusal or failure means for the author. No message repeats a code or key. */
export const problemMessages: Record<AccessProblem, string> = {
  "link-paused": "The author has paused new invitations. Try again later.",
  "link-full":
    "All places for this general link are taken. Ask the author for a place.",
  "link-replaced":
    "The author replaced this link. Ask for the new general link.",
  "link-changed":
    "The invitation settings changed. Check again before continuing.",
  "request-changed":
    "This request already has a different result. Check again for its current status.",
  "code-empty": "Enter the activation code you were given.",
  "code-malformed":
    "That doesn't look like an activation code. Codes have 20 letters and digits, usually in four groups of five.",
  "invalid-code":
    "This activation code isn't recognized. Check it against the code you were given, or ask for a new one.",
  "code-spent":
    "This activation code has already been used. Each code works once, in one browser. Ask for a new code to activate this browser.",
  "not-activated":
    "This browser isn't activated for sharing. Activate it with a code before enabling a new book.",
  "book-exists":
    "Sharing could not be enabled because of an identity clash. Nothing was shared. Try again.",
  "no-access":
    "The sharing service no longer accepts this browser's access to this book. Use the book's recovery key to restore it.",
  "key-not-recognized":
    "This recovery key isn't recognized. It may have been replaced by a newer key, or the file may be from somewhere else.",
  "wrong-book":
    "This recovery key belongs to a different book. A key only restores the book it was made for.",
  "already-shared":
    "This book already has sharing enabled in this browser, under a different key.",
  "no-round":
    "This round isn't on the sharing service. It may have been discarded in another browser.",
  "round-exists":
    "The round couldn't be published because of an identity clash. Nothing was shared. Review it and publish again.",
  "round-name-taken":
    "Another round of this book already has this name. Choose a different name so you can tell them apart.",
  "parts-missing":
    "Not all of the copy reached the sharing service. Readers can't see any of it. Try again.",
  "round-unpublished":
    "This round was never published, so there's nothing to close. Discard its unfinished upload instead.",
  "round-published":
    "This round has been published, so it can't be discarded. Close it instead.",
  "round-closed":
    "This round has closed, so nothing was changed. Reopen it to give readers access again.",
  "round-changed":
    "This round was changed in another window or browser, so nothing was changed here. Its current state is shown under Your rounds. Check it, then try again.",
  "deadline-passed":
    "That closing date has already passed by the sharing service's clock. Choose a later date and time.",
  "other-service":
    "This recovery key belongs to a different sharing service, so it can't be used here.",
  "not-a-key":
    "That file isn't a book recovery key. Choose the .novelway-key file you downloaded when you enabled sharing.",
  "newer-key":
    "This recovery key was made by a newer version of the app. Update the app, then try again.",
  "damaged-key":
    "This recovery key file is damaged or incomplete. Try another copy of it.",
  unavailable:
    "The sharing service can't be reached right now. Nothing was lost: try again when you're online. Writing, reading, PDFs, backups and transfers keep working without it.",
  "invalid-request":
    "The sharing service didn't accept the request. Nothing was changed. Try again, or update the app.",
  "too-large": "The sharing service didn't accept the request. Try again.",
  "not-found":
    "This version of the app doesn't match the sharing service. Update the app, then try again.",
  "origin-not-allowed":
    "The sharing service doesn't accept requests from this copy of the app.",
};

/** The sharing panel's static structure; book titles and rounds are added as text. */
export const sharingMarkup = `<h3 id="sharing-title">Sharing with readers</h3>
<p class="sharing-disclosure">Sharing uses an online service run for this pilot. What you share is sent over an encrypted connection and kept privately, but <strong>the service's administrators could technically read it</strong>. Nothing is sent until you activate sharing or recover a book here. Writing, reading, PDFs, backups and transfers never need the service.</p>
<p id="sharing-status" class="sharing-status" role="status" aria-live="polite" tabindex="-1"></p>
<p id="sharing-checking">Checking sharing access…</p>
<div id="sharing-unavailable" hidden>
  <p>Sharing access can't be checked right now. Your book is safe in this browser.</p>
  <p><button type="button" id="sharing-retry">Check again</button></p>
</div>
<p id="sharing-ack-field" hidden>
  <label class="sharing-ack"><input type="checkbox" id="sharing-ack" /> I understand that the service's administrators could read what I share.</label>
</p>
<form id="sharing-activate" novalidate hidden>
  <h4>Activate sharing in this browser</h4>
  <p>An activation code lets this browser start sharing books. It works once.</p>
  <p class="round-field">
    <label for="sharing-code">Activation code</label>
    <input id="sharing-code" name="code" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-describedby="sharing-code-hint" />
    <span id="sharing-code-hint" class="round-hint">For example ABCDE-12345-FGHJK-67890.</span>
  </p>
  <p><button type="submit">Activate sharing</button></p>
</form>
<div id="sharing-enable" hidden>
  <p>Sharing is active in this browser. Enabling it for this book creates the book's recovery key, which you download next.</p>
  <p><button type="button" id="sharing-enable-button">Enable sharing for this book</button></p>
</div>
<div id="sharing-shared" hidden>
  <p id="sharing-shared-summary"></p>
  <div id="sharing-key-ready" class="sharing-key" hidden>
    <p><strong>Download this book's recovery key now.</strong> It is the only way to regain control of this book's rounds from another browser, or if this browser's data is cleared. It isn't kept in this browser or in your backups.</p>
    <p><button type="button" id="sharing-download">Download recovery key</button></p>
  </div>
  <div id="sharing-key-missing" class="sharing-key" hidden>
    <p><strong>This book's recovery key hasn't been downloaded.</strong> Create a new one and download it. Any earlier key for this book stops working.</p>
    <p><button type="button" id="sharing-new-key">Create a new recovery key</button></p>
  </div>
  <p id="sharing-key-saved" hidden>You downloaded this book's recovery key. If it might have been lost or seen by someone else, replace it: the old key stops working. <button type="button" id="sharing-replace-key">Replace recovery key</button></p>
</div>
<p id="sharing-lost" hidden>The sharing service no longer accepts this browser's access to this book. Choose the book's recovery key below to restore it.</p>
<form id="sharing-recover" novalidate hidden>
  <h4>Recover this book from another browser</h4>
  <p>If you enabled sharing for this book in another browser, choose its recovery key to control the book's rounds here too. A key restores only its own book. It doesn't activate this browser for new books.</p>
  <p class="round-field">
    <label for="sharing-key-file">Book recovery key file</label>
    <input type="file" id="sharing-key-file" accept=".novelway-key,application/json" />
  </p>
  <p><button type="submit">Recover this book</button></p>
</form>
<details class="sharing-help">
  <summary>Activation codes and recovery keys</summary>
  <p><strong>An activation code</strong> lets one browser start sharing books. Another browser needs its own code to start sharing new books.</p>
  <p><strong>A book recovery key</strong> restores control of one book and its rounds in any browser. It can't start sharing other books. Opening a copy of the book, or knowing its title, gives no access to its rounds.</p>
  <p>Keep each key file somewhere private, such as a password manager or a drive only you use. Anyone with the file can control the book's rounds. Backups and transfers never include it.</p>
</details>`;
