import type { WritingSession } from "./writing-session";
import { orderedChapters } from "./writing-book";

export interface ChapterSwitcherPorts {
  /** Whether unsaved work elsewhere allows another chapter to open. */
  canSwitch(): boolean;
  /** Apply or drop other pending forms first; false refuses the switch. */
  settle(): boolean;
  /** Runs before another chapter opens, while the current one is shown. */
  leaving(): void;
  /** Runs once the chosen chapter is open; focus its text if asked. */
  opened(focusText: boolean): void;
}

/** The chapter list beside the chapter title, grouped by act. */
export function mountChapterSwitcher(
  root: HTMLElement,
  session: WritingSession,
  ports: ChapterSwitcherPorts,
) {
  root.innerHTML = `<label for="current-chapter">Current chapter</label><select id="current-chapter"></select>`;
  const selector = root.querySelector("select");
  if (!selector) throw new Error("Missing chapter switcher");
  let structureKey = "";
  const options = () => {
    const { book } = session.state;
    selector.replaceChildren();
    let group: { id: string; element: HTMLOptGroupElement } | undefined;
    for (const chapter of orderedChapters(book)) {
      const act = book.groups.find((item) =>
        item.chapterIds.includes(chapter.id),
      );
      if (act && act.id !== group?.id) {
        const element = document.createElement("optgroup");
        element.label = act.title;
        selector.append(element);
        group = { id: act.id, element };
      }
      if (!act) group = undefined;
      const option = new Option(chapter.title, chapter.id);
      (group?.element ?? selector).append(option);
    }
  };
  const render = () => {
    const { book } = session.state;
    const key = JSON.stringify([
      orderedChapters(book).map(({ id, title }) => ({ id, title })),
      book.groups,
    ]);
    if (key !== structureKey) {
      structureKey = key;
      options();
    }
    selector.value = session.hasActiveChapter ? session.activeChapter.id : "";
    selector.disabled = !session.hasActiveChapter || !ports.canSwitch();
  };
  selector.addEventListener("change", () => {
    // Settling may re-render this list, so read the choice first.
    choose(selector.value);
    render();
  });
  /** Open a chosen chapter with its text focused, once pending work allows. */
  function choose(chapterId: string): boolean {
    if (!ports.canSwitch() || !ports.settle()) return false;
    open(chapterId, true);
    return true;
  }
  /** Open a chapter as choosing it here does. */
  function open(chapterId: string, focusText: boolean) {
    ports.leaving();
    session.selectChapter(chapterId);
    ports.opened(focusText);
  }
  render();
  return { render, open, choose };
}
