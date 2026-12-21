const NOTICE_CLASS = "trashed-book";

/**
 * Replace a book page with an explicit Trash state. The page never falls
 * back to another novel; the author restores this one from Trash instead.
 */
export function showTrashedBook(root: HTMLElement): void {
  root.hidden = true;
  if (root.previousElementSibling?.classList.contains(NOTICE_CLASS)) return;
  const notice = document.createElement("section");
  notice.className = NOTICE_CLASS;
  notice.setAttribute("role", "status");
  notice.innerHTML = `<h1>This novel is in Trash</h1><p>It is kept with all its writing, notes, pictures and settings. Restore it from Trash to write, read, print or back it up again.</p><a href="/trash.html">Open Trash</a> <a href="/">Bookshelf</a>`;
  root.before(notice);
}

/** Show the page again once its novel has been restored elsewhere. */
export function hideTrashedBook(root: HTMLElement): void {
  const notice = root.previousElementSibling;
  if (!notice?.classList.contains(NOTICE_CLASS)) return;
  notice.remove();
  root.hidden = false;
}
