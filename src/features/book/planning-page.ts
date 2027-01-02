import {
  mountIdeaBoardView,
  mountMindMapView,
  type IdeaBoardView,
  type MindMapView,
} from "../brainstorming";
import { orderedChapters } from "./writing-book";
import type { WritingSession } from "./writing-session";

/** The address fragment that opens Planning, so a reload returns to it. */
export const PLANNING_HASH = "#planning";

export interface PlanningPage {
  readonly board: IdeaBoardView;
  readonly maps: MindMapView;
  isOpen(): boolean;
  /** Show Planning in place of the writing page and focus its first tool. */
  open(): void;
  /** Return to the writing page; `refocus` puts focus back on the opener. */
  close(refocus?: boolean): void;
  render(): void;
  dispose(): void;
}

/**
 * The book's Planning page: the idea board and mind maps. Like Citations it
 * is a page inside the writing workspace, sharing its session, editing
 * control and autosave, so no save or editing lock is duplicated. The
 * writing page is hidden, not removed, so the editor and its undo history
 * survive the visit (ADR 0065).
 */
export function mountPlanningPage(
  root: HTMLElement,
  session: WritingSession,
  links: {
    writingPage: HTMLElement;
    opener: HTMLButtonElement;
    scheduleSave(): void;
    retry(): void;
    draftChanged(): void;
    /** Close any other page that replaces the writing page. */
    beforeOpen(): void;
  },
): PlanningPage {
  root.innerHTML = `<p><button type="button" data-back>Back to writing</button></p>
    <section id="idea-board" aria-labelledby="idea-board-heading"></section>
    <section id="mind-maps" aria-labelledby="mind-maps-heading"></section>`;
  const part = (selector: string) => {
    const found = root.querySelector<HTMLElement>(selector);
    if (!found) throw new Error(`Planning control missing: ${selector}`);
    return found;
  };
  const brainstorming = () => {
    const { book, access, conflict, status, error } = session.state;
    return {
      bookId: book.id,
      book,
      chapters: orderedChapters(book).map(({ id, title }) => ({ id, title })),
      removedChapters: book.trash.map(({ chapter }) => ({
        id: chapter.id,
        title: chapter.title,
      })),
      editable: access === "editable" && !conflict,
      status,
      error,
    };
  };
  const shared = {
    scheduleSave: links.scheduleSave,
    retry: links.retry,
    draftChanged: links.draftChanged,
  };
  const board = mountIdeaBoardView(part("#idea-board"), {
    ...shared,
    read: () => {
      const { book, ...rest } = brainstorming();
      return { ...rest, board: book.ideaBoard };
    },
    run: (command) => session.changeIdeaBoard(command),
  });
  const maps = mountMindMapView(part("#mind-maps"), {
    ...shared,
    read: () => {
      const { book, ...rest } = brainstorming();
      return { ...rest, mindMaps: book.mindMaps };
    },
    run: (command) => session.changeMindMaps(command),
  });
  const show = (planning: boolean) => {
    root.hidden = !planning;
    links.writingPage.hidden = planning;
    links.opener.setAttribute("aria-pressed", String(planning));
    const { pathname, search } = location;
    history.replaceState(
      history.state,
      "",
      pathname + search + (planning ? PLANNING_HASH : ""),
    );
  };
  const page: PlanningPage = {
    board,
    maps,
    isOpen: () => !root.hidden,
    open() {
      if (page.isOpen()) return;
      links.beforeOpen();
      show(true);
      page.render();
      part("#idea-board-heading").focus();
    },
    close(refocus = true) {
      if (!page.isOpen()) return;
      show(false);
      if (refocus) links.opener.focus();
    },
    render() {
      board.render();
      maps.render();
    },
    dispose() {
      board.dispose();
      maps.dispose();
    },
  };
  links.opener.addEventListener("click", () => {
    if (page.isOpen()) page.close();
    else page.open();
  });
  part("[data-back]").addEventListener("click", () => page.close());
  root.hidden = true;
  return page;
}
