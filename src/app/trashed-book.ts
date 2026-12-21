import { BookInTrashError, BookMissingError } from "../features/book";

const NOTICE_CLASS = "trashed-book";

const NOTICES = {
  trash: `<h1>This novel is in Trash</h1><p>It is kept with all its writing, notes, pictures and settings. Restore it from Trash to write, read, print or back it up again.</p><a href="/trash.html">Open Trash</a> <a href="/">Bookshelf</a>`,
  missing: `<h1>This novel is not in your library</h1><p>It may have been removed permanently from Trash, or this link is out of date. No other novel was opened or changed.</p><a href="/">Bookshelf</a> <a href="/trash.html">Open Trash</a>`,
} as const;
type Unavailable = keyof typeof NOTICES;

/** Which explicit state a refused book command calls for, if any. */
export function unavailableBook(error: unknown): Unavailable | null {
  if (error instanceof BookInTrashError) return "trash";
  if (error instanceof BookMissingError) return "missing";
  return null;
}

/**
 * Replace a book page with an explicit Trash or missing-novel state. The
 * page never falls back to another novel.
 */
export function showUnavailableBook(
  root: HTMLElement,
  state: Unavailable,
): void {
  root.hidden = true;
  const existing = root.previousElementSibling;
  if (existing?.classList.contains(NOTICE_CLASS)) {
    if (existing.getAttribute("data-state") === state) return;
    existing.remove();
  }
  const notice = document.createElement("section");
  notice.className = NOTICE_CLASS;
  notice.dataset.state = state;
  notice.setAttribute("role", "status");
  notice.innerHTML = NOTICES[state];
  root.before(notice);
}

export function showTrashedBook(root: HTMLElement): void {
  showUnavailableBook(root, "trash");
}

/** Show the page again once its novel has been restored elsewhere. */
export function hideTrashedBook(root: HTMLElement): void {
  const notice = root.previousElementSibling;
  if (!notice?.classList.contains(NOTICE_CLASS)) return;
  notice.remove();
  root.hidden = false;
}
