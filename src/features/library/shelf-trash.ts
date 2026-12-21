import { trashFailure } from "./book-trash";

export interface ShelfTrashPorts {
  trash(entryId: string): Promise<void>;
  restore(entryId: string): Promise<void>;
}

const TRASH_FAILED =
  "Could not move the novel to Trash. Nothing was changed. Check browser storage and try again.";
const UNDO_FAILED =
  "Could not restore the novel. It is still in Trash with all its writing. Try again from Trash.";

function logFailure(context: string, error: unknown) {
  console.error(context, error instanceof Error ? error.name : "Storage error");
}

function setMenu(toggle: HTMLButtonElement, open: boolean) {
  toggle.setAttribute("aria-expanded", String(open));
  const actions = document.getElementById(
    toggle.getAttribute("aria-controls") ?? "",
  );
  if (actions) actions.hidden = !open;
}

function closeMenus(shelf: HTMLElement, except?: HTMLButtonElement) {
  for (const toggle of shelf.querySelectorAll<HTMLButtonElement>(
    '[data-action="menu"][aria-expanded="true"]',
  ))
    if (toggle !== except) setMenu(toggle, false);
}

/**
 * Card actions menus and their Move to Trash command. Results appear in
 * `notice`, outside the grid, with an Undo action that restores the entry.
 */
export function mountShelfTrash(
  shelf: HTMLElement,
  notice: HTMLElement,
  ports: ShelfTrashPorts,
  refresh: () => Promise<void>,
) {
  function show(text: string, alert: boolean, ...actions: HTMLElement[]) {
    const paragraph = document.createElement("p");
    if (alert) paragraph.setAttribute("role", "alert");
    paragraph.textContent = text;
    notice.replaceChildren(paragraph, ...actions);
  }

  async function trash(button: HTMLButtonElement) {
    const entryId = button.dataset.entry ?? "";
    const title = button.dataset.title ?? "Novel";
    // One command per click; the card disappears once the change commits.
    button.disabled = true;
    try {
      await ports.trash(entryId);
    } catch (error) {
      logFailure("Move to Trash failed", error);
      show(trashFailure(error, TRASH_FAILED), true);
      return;
    } finally {
      button.disabled = false;
    }
    const undo = document.createElement("button");
    undo.type = "button";
    undo.textContent = "Undo";
    undo.onclick = () => {
      undo.disabled = true;
      void restore(entryId, title);
    };
    const open = document.createElement("a");
    open.href = "/trash.html";
    open.textContent = "Open Trash";
    show(`“${title}” moved to Trash.`, false, undo, open);
    await refresh();
    undo.focus();
  }

  async function restore(entryId: string, title: string) {
    try {
      await ports.restore(entryId);
    } catch (error) {
      logFailure("Undo failed", error);
      show(trashFailure(error, UNDO_FAILED), true);
      return;
    }
    show(`“${title}” is back on your bookshelf.`, false);
    await refresh();
    shelf
      .querySelector<HTMLAnchorElement>(
        `a[href="/writing.html?entry=${encodeURIComponent(entryId)}"]`,
      )
      ?.focus();
  }

  shelf.addEventListener("click", (event) => {
    const target = event.target;
    const button =
      target instanceof Element
        ? target.closest<HTMLButtonElement>("button[data-entry]")
        : null;
    if (!button) return closeMenus(shelf);
    if (button.dataset.action === "menu") {
      closeMenus(shelf, button);
      setMenu(button, button.getAttribute("aria-expanded") !== "true");
    } else if (button.dataset.action === "trash") {
      closeMenus(shelf);
      void trash(button);
    }
  });
  shelf.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    const open = shelf.querySelector<HTMLButtonElement>(
      '[data-action="menu"][aria-expanded="true"]',
    );
    if (!open) return;
    setMenu(open, false);
    open.focus();
  });
}
