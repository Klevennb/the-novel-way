import { trashFailure, trashedTitle, type TrashedNovel } from "./book-trash";

export interface TrashViewPorts {
  list(): Promise<TrashedNovel[]>;
  restore(entryId: string): Promise<void>;
  diagnostic(): Promise<void>;
}

const LOAD_ERROR =
  "Could not open book Trash. Novels in Trash are kept. Check storage permissions or use a compatible version, then retry.";
const RESTORE_ERROR =
  "Could not restore the novel. It is still in Trash with all its writing. Check browser storage and try again.";
const EMPTY =
  "Trash is empty. Novels you move to Trash stay here, with all their writing, until you restore them.";

function logFailure(context: string, error: unknown) {
  console.error(context, error instanceof Error ? error.name : "Storage error");
}

function paragraph(text: string, role?: "alert") {
  const element = document.createElement("p");
  if (role) element.setAttribute("role", role);
  element.textContent = text;
  return element;
}

function link(text: string, href: string) {
  const element = document.createElement("a");
  element.href = href;
  element.textContent = text;
  return element;
}

function trashedDate(value: string) {
  return (
    "Moved to Trash " +
    new Date(value).toLocaleDateString(undefined, { dateStyle: "medium" })
  );
}

function row(novel: TrashedNovel) {
  const item = document.createElement("li");
  const title = document.createElement("strong");
  title.textContent = trashedTitle(novel);
  const details = document.createElement("small");
  details.textContent = [
    novel.summary?.author.trim(),
    trashedDate(novel.trashedAt),
  ]
    .filter(Boolean)
    .join(" · ");
  const restore = document.createElement("button");
  restore.type = "button";
  restore.dataset.entry = novel.id;
  restore.textContent = "Restore";
  restore.setAttribute("aria-label", "Restore " + trashedTitle(novel));
  item.append(title, details, restore);
  return item;
}

/**
 * The book Trash list. Restoring returns the same library entry to the
 * bookshelf; nothing here deletes a novel.
 */
export function mountTrashView(
  list: HTMLElement,
  notice: HTMLElement,
  ports: TrashViewPorts,
) {
  let loaded: string | null = null;

  function render(novels: TrashedNovel[]) {
    if (!novels.length) return list.replaceChildren(paragraph(EMPTY));
    const items = document.createElement("ul");
    items.append(...novels.map(row));
    list.replaceChildren(items);
  }

  async function load() {
    try {
      const novels = await ports.list();
      const serial = JSON.stringify(novels);
      // Polling usually finds nothing new; leave focus and the DOM alone.
      if (serial === loaded) return;
      loaded = serial;
      render(novels);
    } catch (error) {
      logFailure("Trash unavailable", error);
      loaded = null;
      const retry = document.createElement("button");
      retry.type = "button";
      retry.dataset.action = "retry";
      retry.textContent = "Retry";
      const diagnostic = document.createElement("button");
      diagnostic.type = "button";
      diagnostic.dataset.action = "diagnostic";
      diagnostic.textContent = "Download storage diagnostic";
      list.replaceChildren(paragraph(LOAD_ERROR, "alert"), retry, diagnostic);
    }
  }

  async function restore(button: HTMLButtonElement) {
    const entryId = button.dataset.entry ?? "";
    const title = button.closest("li")?.querySelector("strong")?.textContent;
    button.disabled = true;
    try {
      await ports.restore(entryId);
    } catch (error) {
      logFailure("Restore failed", error);
      button.disabled = false;
      notice.replaceChildren(
        paragraph(trashFailure(error, RESTORE_ERROR), "alert"),
      );
      return;
    }
    const open = link(
      "Open novel",
      "/writing.html?entry=" + encodeURIComponent(entryId),
    );
    notice.replaceChildren(
      paragraph(`“${title ?? "Novel"}” is back on your bookshelf.`),
      open,
      link("Bookshelf", "/"),
    );
    await load();
    open.focus();
  }

  async function diagnostic() {
    try {
      await ports.diagnostic();
    } catch (error) {
      logFailure("Diagnostic failed", error);
      notice.replaceChildren(
        paragraph(
          "Diagnostic failed. Check storage permissions and retry.",
          "alert",
        ),
      );
    }
  }

  list.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLButtonElement)) return;
    if (target.dataset.entry !== undefined) void restore(target);
    else if (target.dataset.action === "retry") void load();
    else if (target.dataset.action === "diagnostic") void diagnostic();
  });
  void load();
  return load;
}
