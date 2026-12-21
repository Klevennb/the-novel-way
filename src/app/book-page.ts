import {
  BrowserWritingRepository,
  WRITING_DATABASE_NAME,
} from "../platform/browser/writing-repository";
import { watchWritingChanges } from "../platform/browser/writing-signals";
import { BookInTrashError } from "../features/book";
import { hideTrashedBook, showTrashedBook } from "./trashed-book";

// Capture the route once, including an explicitly invalid empty selection.
export const entryId =
  new URLSearchParams(location.search).get("entry") ?? undefined;

/** Update real anchors so modified clicks, copied URLs and fragments work too. */
export function bindBookLinks(root: HTMLElement, selected = entryId) {
  if (selected === undefined) return;
  for (const link of root.querySelectorAll<HTMLAnchorElement>("a[href]")) {
    const url = new URL(link.href);
    if (
      url.origin !== location.origin ||
      !/^\/(writing|reader|print|progress)\.html$/.test(url.pathname)
    )
      continue;
    url.searchParams.set("entry", selected);
    link.href = url.href;
  }
}

/**
 * Read-only pages share one fixed selection, including lazy page counts.
 * A trashed selection replaces `root` with an explicit Trash state until the
 * novel is restored; the page's own error handling still sees the failure.
 */
export function openBookPage(root: HTMLElement) {
  const repository = new BrowserWritingRepository(
    undefined,
    undefined,
    entryId,
  );
  return {
    load: async () => {
      try {
        const raw = await repository.load();
        hideTrashedBook(root);
        return raw;
      } catch (error) {
        if (error instanceof BookInTrashError) showTrashedBook(root);
        throw error;
      }
    },
    watch: (refresh: () => void) =>
      watchWritingChanges(WRITING_DATABASE_NAME, refresh, repository.context),
    close: () => repository.close(),
  };
}
