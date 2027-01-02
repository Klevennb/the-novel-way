import { mountCitationsView, type CitationsView } from "../citations";
import { bookCitations } from "./writing-book";
import type { WritingSession } from "./writing-session";

export interface CitationsPage extends CitationsView {
  /**
   * Show the page. `returnTo` runs instead of focusing the opener when the
   * author goes back, so a visit started while citing returns to the text.
   */
  open(returnTo?: () => void): void;
  /** Go back to writing; `refocus` false leaves focus to the next page. */
  close(refocus?: boolean): void;
}

/**
 * The Citations and references page shares the writing workspace's session,
 * editing control and autosave. The writing page is hidden, not removed, so
 * the editor, its pending text and its undo history survive the visit.
 */
export function mountCitationsPage(
  root: HTMLElement,
  session: WritingSession,
  links: {
    writingPage: HTMLElement;
    opener: HTMLButtonElement;
    scheduleSave(): void;
    draftChanged(): void;
    /** Close any other page that replaces the writing page. */
    beforeOpen(): void;
  },
): CitationsPage {
  const show = (citations: boolean) => {
    root.hidden = !citations;
    links.writingPage.hidden = citations;
    links.opener.setAttribute("aria-pressed", String(citations));
  };
  const view = mountCitationsView(root, {
    read: () => {
      const { book, access, conflict, status, error } = session.state;
      return {
        bookId: book.id,
        citations: bookCitations(book),
        editable: access === "editable" && !conflict,
        status,
        error,
      };
    },
    run: (command) => session.changeCitations(command),
    scheduleSave: links.scheduleSave,
    retry: () => {
      void session.flush();
    },
    draftChanged: links.draftChanged,
    close: () => page.close(),
  });
  let returnTo: (() => void) | undefined;
  const page: CitationsPage = {
    ...view,
    open(next) {
      links.beforeOpen();
      returnTo = next;
      show(true);
      view.render();
      view.focus();
    },
    close(refocus = true) {
      const back = returnTo;
      returnTo = undefined;
      show(false);
      if (!refocus) return;
      if (back) back();
      else links.opener.focus();
    },
  };
  links.opener.addEventListener("click", () => {
    if (root.hidden) page.open();
    else page.close();
  });
  show(false);
  return page;
}
