import { saveBarMarkup } from "./save-bar-view";

/**
 * The writing page in reading and focus order. The chapter comes first,
 * right under a compact header and the save bar; the book's details,
 * structure and planning tools follow it. A skip link reaches the text.
 * Writing controls sit outside `#writing-page`, so they stay available
 * while Citations replaces it.
 */
export const writingPageMarkup = `<a class="skip-link" href="#chapter-text">Skip to chapter text</a>
<header class="writing-header"><a class="bookshelf-link" href="/">Bookshelf</a><h1>My book</h1><nav aria-label="Book pages"><a href="/reader.html">Read book</a><a href="/print.html">Print and PDF</a><a href="/progress.html">Writing progress</a><a href="/beta-reading.html">Beta Reading</a><button type="button" id="open-citations" aria-pressed="false">Citations and references</button></nav></header>
${saveBarMarkup}<div id="access-notice" class="access-notice" data-access="editable"><p id="ownership" aria-live="polite"></p><button id="takeover">Take editing control</button></div>
<section id="citations" aria-labelledby="citations-heading" hidden></section>
<div id="writing-page">
<div class="writing-columns"><section id="editor-region" aria-labelledby="chapter-heading"><div class="chapter-bar"><h2 id="chapter-heading" tabindex="-1">Chapter 1</h2><div id="chapter-switcher"></div></div><div id="editor-host"></div></section><section id="notes-region" aria-label="Private chapter notes"></section></div>
<section id="feature-error" hidden><h2>The editor could not be displayed</h2><p>Your draft and recovery controls remain available. Download a recovery copy or try opening the editor again.</p><button id="retry-editor">Retry editor</button></section>
<div class="book-planning"><section id="book-details"></section><section id="chapter-organization" aria-label="Chapter organization"></section><section id="idea-board" aria-label="Idea board"></section><section id="mind-maps" aria-label="Mind maps"></section></div>
</div>
<section aria-label="Writing controls"><button id="release">Release editing control</button><button id="refresh">Check for changes</button></section>
<section id="conflict" hidden aria-labelledby="conflict-title"><h2 id="conflict-title" tabindex="-1">Your draft needs recovery</h2><p>The saved version and your draft are separate. Download your draft before continuing with the saved version.</p><label for="draft-copy">Your unsaved draft</label><textarea id="draft-copy" readonly></textarea><label for="committed-copy">Committed chapter</label><textarea id="committed-copy" readonly></textarea><button id="use-saved">Download draft and use saved version</button><p id="conflict-message" aria-live="polite"></p></section>
<p class="help">Writing is stored in this browser on this device. Keep recovery copies. Browser warnings cannot protect against every crash or shutdown.</p>`;
