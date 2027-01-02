import { saveBarMarkup } from "./save-bar-view";
import { conflictMarkup } from "./conflict-view";

/**
 * The writing page in reading and focus order. The chapter comes first,
 * right under a compact header and the save bar, with its notes and the
 * chapter list beside it on wider screens; the book's details follow. The
 * idea board and mind maps are on the Planning page (planning-page.ts).
 * A skip link reaches the text. Focus mode (focus-mode.ts) hides all but
 * the chapter title, the text and the save bar.
 * Writing controls sit outside `#writing-page`, so they stay available
 * while Citations or Planning replaces it.
 */
export const writingPageMarkup = `<a class="skip-link" href="#chapter-text">Skip to chapter text</a>
<header class="writing-header"><a class="bookshelf-link" href="/">Bookshelf</a><h1>My book</h1><nav aria-label="Book pages"><a href="/reader.html">Read book</a><a href="/print.html">Print and PDF</a><a href="/progress.html">Writing progress</a><a href="/beta-reading.html">Beta Reading</a><button type="button" id="open-planning" aria-pressed="false">Planning</button><button type="button" id="open-citations" aria-pressed="false">Citations and references</button></nav></header>
${saveBarMarkup}<div id="access-notice" class="access-notice" data-access="editable"><p id="ownership" aria-live="polite"></p><button id="takeover">Take editing control</button></div>
<section id="citations" aria-labelledby="citations-heading" hidden></section>
<div id="planning" role="region" aria-label="Planning" hidden></div>
<div id="writing-page">
<div class="writing-columns"><section id="editor-region" aria-labelledby="chapter-heading"><div class="chapter-bar"><h2 id="chapter-heading" tabindex="-1">Chapter 1</h2><div id="chapter-switcher"></div></div><p id="goal-line" class="goal-line" hidden></p><div id="editor-host"></div><div id="empty-manuscript" class="empty-manuscript" hidden></div></section><div class="writing-side"><section id="notes-region" aria-label="Private chapter notes"></section><section id="chapter-organization" aria-label="Chapter organization"></section></div></div>
<section id="feature-error" hidden><h2>The editor could not be displayed</h2><p>Your draft and recovery controls remain available. Download a recovery copy or try opening the editor again.</p><button id="retry-editor">Retry editor</button></section>
<div class="book-settings"><section id="book-details"></section></div>
</div>
<section class="writing-controls" aria-label="Writing controls"><button id="release">Release editing control</button><button id="refresh">Check for changes</button></section>
${conflictMarkup}
<p class="help">Writing is stored in this browser on this device. Keep recovery copies. Browser warnings cannot protect against every crash or shutdown.</p>`;
