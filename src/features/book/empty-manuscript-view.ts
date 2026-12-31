import type { WritingSession } from "./writing-session";

export interface EmptyManuscriptPorts {
  /** Create a first chapter and open it, ready for words. */
  create(): void;
  /** Show the chapter trash with focus on its first restore button. */
  showTrash(): void;
}

/**
 * Where the text would be, a book with no chapters offers its way back:
 * a new chapter, or one restored from trash.
 */
export function mountEmptyManuscript(
  root: HTMLElement,
  session: WritingSession,
  ports: EmptyManuscriptPorts,
) {
  root.innerHTML = `<p data-empty-message></p><button type="button" data-create-first>Create a chapter</button><button type="button" data-restore-first>Restore from trash</button>`;
  const part = <T extends HTMLElement>(selector: string) => {
    const found = root.querySelector<T>(selector);
    if (!found)
      throw new Error(`Missing empty manuscript control: ${selector}`);
    return found;
  };
  const create = part<HTMLButtonElement>("[data-create-first]");
  const restore = part<HTMLButtonElement>("[data-restore-first]");
  create.addEventListener("click", () => ports.create());
  restore.addEventListener("click", () => ports.showTrash());
  return {
    render() {
      const { book, access, conflict } = session.state;
      root.hidden = session.hasActiveChapter;
      if (root.hidden) return;
      const editable = access === "editable" && !conflict;
      const trashed = book.trash.length > 0;
      part("[data-empty-message]").textContent = trashed
        ? "This book has no chapters. Create one, or restore a removed chapter with its writing and notes."
        : "This book has no chapters. Create one to start writing.";
      restore.hidden = !trashed;
      create.disabled = !editable;
    },
  };
}
