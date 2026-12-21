import { shelfCard } from "./shelf-card";
import { mountShelfTrash, type ShelfTrashPorts } from "./shelf-trash";
import {
  filterShelf,
  foldSearchText,
  searchAnnouncement,
  type ShelfItem,
} from "./shelf-search";

export type { ShelfItem } from "./shelf-search";

export interface BookshelfPorts extends ShelfTrashPorts {
  displayCover(id: string): Promise<{ url: string } | undefined>;
  list(): Promise<ShelfItem[]>;
  diagnostic(): Promise<void>;
}
export interface BookshelfElements {
  shelf: HTMLElement;
  search: HTMLInputElement;
  /** A polite status region outside the grid, so cards are not re-read. */
  status: HTMLElement;
  /** Visible results of card actions, outside the re-rendered grid. */
  notice: HTMLElement;
}

/** Let typing settle before announcing, so each keystroke is not read out. */
const ANNOUNCEMENT_DELAY_MS = 400;

const LOAD_ERROR =
  "Could not open your library. Keep your browser data intact. Check storage permissions or use a compatible version.";
const REFRESH_ERROR =
  "Could not refresh your library. These novels may be out of date and will update when storage is available again.";

function newTile() {
  const tile = document.createElement("a");
  tile.className = "new";
  tile.href = "/setup.html";
  tile.innerHTML =
    '<span class="new-cover" aria-hidden="true">+</span>Start New Novel';
  return tile;
}

function message(text: string, role?: "alert") {
  const section = document.createElement("section");
  const paragraph = document.createElement("p");
  if (role) paragraph.setAttribute("role", role);
  paragraph.textContent = text;
  section.append(paragraph);
  return section;
}

function button(label: string, action: string) {
  const control = document.createElement("button");
  control.type = "button";
  control.textContent = label;
  control.dataset.action = action;
  return control;
}

function logFailure(context: string, error: unknown) {
  console.error(context, error instanceof Error ? error.name : "Storage error");
}

export function mountBookshelf(
  { shelf, search, status, notice }: BookshelfElements,
  ports: BookshelfPorts,
) {
  let items: ShelfItem[] | null = null;
  const cards = new Map<string, HTMLElement>();
  let loaded = "";
  let stale = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function announce() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!items) return;
      const count = filterShelf(items, search.value).length;
      const text = searchAnnouncement(search.value, count, items.length);
      if (status.textContent !== text) status.textContent = text;
    }, ANNOUNCEMENT_DELAY_MS);
  }

  /** Identify the focused grid control so a re-render can restore it. */
  function focusedKey() {
    const active = document.activeElement;
    if (!(active instanceof HTMLElement) || !shelf.contains(active))
      return null;
    return (
      active.getAttribute("href") ??
      [active.dataset.action, active.dataset.entry].join(":")
    );
  }
  function restoreFocus(key: string | null) {
    if (key === null) return;
    const controls = [...shelf.querySelectorAll<HTMLElement>("a, button")];
    const same = controls.find(
      (control) =>
        control.getAttribute("href") === key ||
        [control.dataset.action, control.dataset.entry].join(":") === key,
    );
    // A card removed by another tab leaves focus in the grid, not the page.
    (same ?? controls[0])?.focus();
  }

  function render() {
    if (!items) return;
    const key = focusedKey();
    const tones = new Map(
      items.map(
        (item, index) => [item.id, index % 2 ? "cool" : "warm"] as const,
      ),
    );
    const matches = filterShelf(items, search.value);
    const nodes: Node[] = [
      newTile(),
      ...matches.map((item) => {
        const cached = cards.get(item.id);
        if (cached) return cached;
        const card = shelfCard(
          item,
          tones.get(item.id) ?? "cool",
          ports.displayCover,
        );
        cards.set(item.id, card);
        return card;
      }),
    ];
    if (!matches.length && foldSearchText(search.value)) {
      const none = message(`No novels match “${search.value.trim()}”.`);
      none.className = "no-matches";
      none.append(button("Clear search", "clear"));
      nodes.push(none);
    }
    if (stale) nodes.push(message(REFRESH_ERROR, "alert"));
    shelf.replaceChildren(...nodes);
    restoreFocus(key);
  }

  function showLoadError() {
    const section = message(LOAD_ERROR, "alert");
    section.append(
      button("Retry", "retry"),
      " ",
      button("Download storage diagnostic", "diagnostic"),
    );
    shelf.replaceChildren(section);
  }

  async function load() {
    if (!items) shelf.textContent = "Loading novels…";
    try {
      const next = await ports.list();
      const serial = JSON.stringify(next);
      // Polling usually finds nothing new; leave focus and the DOM alone.
      if (items && serial === loaded && !stale) return;
      const refreshed = items !== null;
      if (serial !== loaded) cards.clear();
      items = next;
      loaded = serial;
      stale = false;
      render();
      if (refreshed && foldSearchText(search.value)) announce();
    } catch (error) {
      logFailure("Library unavailable", error);
      if (!items) return showLoadError();
      if (!stale) {
        stale = true;
        render();
      }
    }
  }

  // One load at a time; requests made meanwhile coalesce into one more.
  let running: Promise<void> | null = null;
  let again = false;
  function refresh(): Promise<void> {
    if (running) {
      again = true;
      return running;
    }
    running = (async () => {
      do {
        again = false;
        await load();
      } while (again);
    })().finally(() => {
      running = null;
    });
    return running;
  }

  async function diagnostic() {
    try {
      await ports.diagnostic();
    } catch (error) {
      logFailure("Diagnostic failed", error);
      const paragraph = shelf.querySelector("p");
      if (paragraph)
        paragraph.textContent =
          "Diagnostic failed. Check storage permissions and retry.";
    }
  }

  search.addEventListener("input", () => {
    render();
    announce();
  });
  shelf.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLButtonElement)) return;
    const action = target.dataset.action;
    if (action === "retry") void refresh();
    if (action === "diagnostic") void diagnostic();
    if (action !== "clear") return;
    search.value = "";
    render();
    announce();
    search.focus();
  });
  mountShelfTrash(shelf, notice, ports, refresh);
  void refresh();
  return refresh;
}
