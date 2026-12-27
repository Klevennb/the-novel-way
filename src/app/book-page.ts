import {
  BrowserWritingRepository,
  WRITING_DATABASE_NAME,
} from "../platform/browser/writing-repository";
import { watchWritingChanges } from "../platform/browser/writing-signals";
import {
  hideTrashedBook,
  showUnavailableBook,
  unavailableBook,
} from "./trashed-book";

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
      !/^\/(writing|reader|print|progress|beta-reading)\.html$/.test(
        url.pathname,
      )
    )
      continue;
    url.searchParams.set("entry", selected);
    link.href = url.href;
  }
}

/**
 * Read-only pages share one fixed selection, including lazy page counts.
 * A trashed or removed selection replaces `root` with an explicit state, kept
 * for a trashed novel until it is restored; the page's own error handling still sees the failure.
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
        const state = unavailableBook(error);
        if (state) showUnavailableBook(root, state);
        throw error;
      }
    },
    watch: (refresh: () => void) =>
      watchWritingChanges(WRITING_DATABASE_NAME, refresh, repository.context),
    /** The selected library entry's ID, or null when there is none. */
    entryId: async () => (await repository.context.entry())?.id ?? null,
    close: () => repository.close(),
  };
}
