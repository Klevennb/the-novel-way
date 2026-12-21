import { trashFailure, trashedTitle, type TrashedNovel } from "./book-trash";
import {
  TRASH_RETENTION_DAYS,
  isRemovable,
  removableFrom,
  removalFailure,
} from "./permanent-removal";
import { createRemovalDialog } from "./removal-dialog";

export interface TrashViewPorts {
  list(): Promise<TrashedNovel[]>;
  restore(entryId: string): Promise<void>;
  /** Remove the novel that was in Trash since `trashedAt`, as confirmed. */
  remove(entryId: string, trashedAt: string): Promise<void>;
  diagnostic(): Promise<void>;
  /** The current time; injected so tests control the retention boundary. */
  now(): string;
}

const LOAD_ERROR =
  "Could not open book Trash. Novels in Trash are kept. Check storage permissions or use a compatible version, then retry.";
const RESTORE_ERROR =
  "Could not restore the novel. It is still in Trash with all its writing. Check browser storage and try again.";
const REMOVE_ERROR =
  "Could not remove the novel, so nothing was changed. Check browser storage and try again.";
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

const date = (value: string) =>
  new Date(value).toLocaleDateString(undefined, { dateStyle: "medium" });

function button(text: string, label: string, novel: TrashedNovel) {
  const element = document.createElement("button");
  element.type = "button";
  element.dataset.entry = novel.id;
  element.textContent = text;
  element.setAttribute("aria-label", label + " " + trashedTitle(novel));
  return element;
}

/** Removal is offered only after the retention period; until then, say when. */
function removal(novel: TrashedNovel, removable: boolean) {
  if (removable) {
    const remove = button("Remove permanently", "Remove permanently", novel);
    remove.dataset.remove = novel.trashedAt;
    return remove;
  }
  const notice = document.createElement("small");
  notice.textContent = `Can be removed permanently from ${date(removableFrom(novel.trashedAt))}, after ${TRASH_RETENTION_DAYS} days in Trash.`;
  return notice;
}

function row(novel: TrashedNovel, removable: boolean) {
  const item = document.createElement("li");
  const title = document.createElement("strong");
  title.textContent = trashedTitle(novel);
  const details = document.createElement("small");
  details.textContent = [
    novel.summary?.author.trim(),
    "Moved to Trash " + date(novel.trashedAt),
  ]
    .filter(Boolean)
    .join(" · ");
  item.append(
    title,
    details,
    button("Restore", "Restore", novel),
    removal(novel, removable),
  );
  return item;
}

/**
 * The book Trash list. Restoring returns the same library entry to the
 * bookshelf. Permanent removal happens only after the retention period and an
 * explicit confirmation; nothing is ever removed automatically.
 */
export function mountTrashView(
  list: HTMLElement,
  notice: HTMLElement,
  ports: TrashViewPorts,
) {
  let loaded: string | null = null;
  const dialog = createRemovalDialog(list.parentElement ?? list);

  function render(novels: TrashedNovel[], removable: boolean[]) {
    if (!novels.length) return list.replaceChildren(paragraph(EMPTY));
    const items = document.createElement("ul");
    items.append(
      ...novels.map((novel, i) => row(novel, removable[i] ?? false)),
    );
    list.replaceChildren(items);
  }

  async function load() {
    try {
      const novels = await ports.list();
      const now = ports.now();
      const removable = novels.map((novel) =>
        isRemovable(novel.trashedAt, now),
      );
      // Eligibility is part of the state, so polling shows it once reached.
      const serial = JSON.stringify([novels, removable]);
      // Polling usually finds nothing new; leave focus and the DOM alone.
      if (serial === loaded) return;
      loaded = serial;
      render(novels, removable);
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

  async function remove(button: HTMLButtonElement) {
    const entryId = button.dataset.entry ?? "";
    const movedAt = button.dataset.remove ?? "";
    const title =
      button.closest("li")?.querySelector("strong")?.textContent ?? "Novel";
    if (!(await dialog.confirm(title))) return;
    button.disabled = true;
    try {
      await ports.remove(entryId, movedAt);
    } catch (error) {
      logFailure("Permanent removal failed", error);
      button.disabled = false;
      notice.replaceChildren(
        paragraph(removalFailure(error, REMOVE_ERROR), "alert"),
      );
      // The refusal may come from a change elsewhere; show the current state.
      await load();
      return;
    }
    const home = link("Bookshelf", "/");
    notice.replaceChildren(
      paragraph(`“${title}” was removed permanently.`),
      home,
    );
    await load();
    home.focus();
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
    if (target.dataset.remove !== undefined) void remove(target);
    else if (target.dataset.entry !== undefined) void restore(target);
    else if (target.dataset.action === "retry") void load();
    else if (target.dataset.action === "diagnostic") void diagnostic();
  });
  void load();
  return load;
}
