import { isTitleOnly, type ReaderChapter } from "./reader-content";

export interface ContentsPorts {
  open(chapterId: string): void;
}

/** Chapter title, or a stable stand-in so every entry has a name. */
export const chapterLabel = (title: string, index: number) =>
  title.trim() || `Untitled chapter ${index + 1}`;

/** Fill a contents list in manuscript order, marking the current chapter. */
export function renderContents(
  list: HTMLOListElement,
  book: {
    chapters: readonly (ReaderChapter | Pick<ReaderChapter, "id" | "title">)[];
  },
  current: string | undefined,
  ports: ContentsPorts,
): void {
  list.replaceChildren(
    ...book.chapters.map((chapter, index) => {
      const item = document.createElement("li");
      const button = document.createElement("button");
      button.type = "button";
      button.className = "reader-contents-entry";
      button.textContent = chapterLabel(chapter.title, index);
      if ("blocks" in chapter && isTitleOnly(chapter)) {
        const note = document.createElement("span");
        note.className = "reader-contents-note";
        note.textContent = " (no text yet)";
        button.append(note);
      }
      if (chapter.id === current) button.setAttribute("aria-current", "true");
      button.addEventListener("click", () => ports.open(chapter.id));
      item.append(button);
      return item;
    }),
  );
}

/**
 * The narrow-screen contents drawer: a modal dialog, so focus stays inside
 * while it is open, Escape closes it, and focus returns to its opener.
 */
export function mountContentsDrawer(
  dialog: HTMLDialogElement,
  opener: HTMLButtonElement,
) {
  dialog.setAttribute("aria-labelledby", "reader-drawer-title");
  dialog.innerHTML = `<div class="reader-drawer-header"><h2 id="reader-drawer-title">Contents</h2><button type="button" data-close>Close contents</button></div><nav aria-label="Contents"><ol class="reader-contents"></ol></nav>`;
  const list = dialog.querySelector<HTMLOListElement>("ol");
  if (!list) throw new Error("Contents drawer is missing.");
  dialog
    .querySelector("[data-close]")
    ?.addEventListener("click", () => dialog.close());
  // Dismissing returns focus to the opener; choosing a chapter does not,
  // because the chosen chapter's heading takes focus instead.
  let returnFocus = true;
  dialog.addEventListener("close", () => {
    if (returnFocus && opener.isConnected && !opener.hidden) opener.focus();
    returnFocus = true;
  });
  opener.setAttribute("aria-haspopup", "dialog");
  opener.addEventListener("click", () => {
    dialog.showModal();
    (
      list.querySelector<HTMLElement>("[aria-current]") ??
      list.querySelector<HTMLElement>("button")
    )?.focus();
  });
  return {
    list,
    /** Close after a chapter was chosen, leaving focus where it moved. */
    closeForChapter: () => {
      if (!dialog.open) return;
      returnFocus = false;
      dialog.close();
    },
  };
}
