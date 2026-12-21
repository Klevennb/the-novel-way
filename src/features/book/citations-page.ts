import { mountCitationsView, type CitationsView } from "../citations";
import { bookCitations } from "./writing-book";
import type { WritingSession } from "./writing-session";

export interface CitationsPage extends CitationsView {
  open(): void;
  close(): void;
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
  const page: CitationsPage = {
    ...view,
    open() {
      show(true);
      view.render();
      view.focus();
    },
    close() {
      show(false);
      links.opener.focus();
    },
  };
  links.opener.addEventListener("click", () =>
    root.hidden ? page.open() : page.close(),
  );
  show(false);
  return page;
}
