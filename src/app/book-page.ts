import {
  BrowserWritingRepository,
  WRITING_DATABASE_NAME,
} from "../platform/browser/writing-repository";
import { watchWritingChanges } from "../platform/browser/writing-signals";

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

/** Read-only pages share one fixed selection, including lazy page counts. */
export function openBookPage() {
  const repository = new BrowserWritingRepository(
    undefined,
    undefined,
    entryId,
  );
  return {
    load: () => repository.load(),
    watch: (refresh: () => void) =>
      watchWritingChanges(WRITING_DATABASE_NAME, refresh, repository.context),
    close: () => repository.close(),
  };
}
