import { countWords } from "../manuscript/content";
import { orderedChapters, type WritingBook } from "./writing-book";

export interface ChapterListPorts {
  /** Open the chosen chapter with its text focused. */
  open(chapterId: string): void;
  /** A dragged chapter was dropped on another one. */
  drop(draggedId: string, targetId: string): void;
}

const wordLabel = (words: number) =>
  `${words.toLocaleString("en-US")} ${words === 1 ? "word" : "words"}`;

/**
 * The manuscript's chapters in order. Each row opens its chapter, marks the
 * open one and shows its status and word count; rows drag to reorder.
 */
export function mountChapterList(
  list: HTMLOListElement,
  ports: ChapterListPorts,
) {
  let structureKey = "";
  let dragId: string | undefined;
  const rows = new Map<
    string,
    { button: HTMLButtonElement; details: HTMLElement }
  >();
  function row(id: string, title: string, draggable: boolean) {
    const item = document.createElement("li");
    item.draggable = draggable;
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.open = "";
    button.textContent = title;
    button.addEventListener("click", () => ports.open(id));
    const details = document.createElement("span");
    details.className = "chapter-row-details";
    item.append(button, details);
    item.addEventListener("dragstart", () => {
      dragId = id;
    });
    item.addEventListener("dragover", (event) => event.preventDefault());
    item.addEventListener("drop", (event) => {
      event.preventDefault();
      const dragged = dragId;
      dragId = undefined;
      if (dragged) ports.drop(dragged, id);
    });
    rows.set(id, { button, details });
    return item;
  }
  /** Rows are rebuilt only when order, titles or dragging change. */
  function render(
    book: WritingBook,
    currentId: string | undefined,
    draggable: boolean,
  ) {
    const chapters = orderedChapters(book);
    const key = JSON.stringify([
      chapters.map(({ id, title }) => ({ id, title })),
      draggable,
    ]);
    if (key !== structureKey) {
      structureKey = key;
      rows.clear();
      list.replaceChildren(
        ...chapters.map((chapter) => row(chapter.id, chapter.title, draggable)),
      );
    }
    for (const chapter of chapters) {
      const shown = rows.get(chapter.id);
      if (!shown) continue;
      const text = `${chapter.status ?? "Not started"} · ${wordLabel(countWords(chapter.document))}`;
      if (shown.details.textContent !== text) shown.details.textContent = text;
      if (chapter.id === currentId)
        shown.button.setAttribute("aria-current", "true");
      else shown.button.removeAttribute("aria-current");
    }
  }
  return { render };
}
