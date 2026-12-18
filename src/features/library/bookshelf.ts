import type { CatalogSummary } from "./catalog-summary";
export interface ShelfItem {
  id: string;
  summary: CatalogSummary | null;
  lastOpenedAt: string | null;
}

function card(item: ShelfItem) {
  const link = document.createElement("a");
  link.href = "/writing.html?entry=" + encodeURIComponent(item.id);
  const { summary } = item;
  if (!summary) {
    link.className = "unavailable";
    link.textContent = "Novel unavailable · Open recovery";
    return link;
  }
  const title = document.createElement("strong");
  title.textContent = summary.title.trim() || "Untitled novel";
  const count = document.createElement("span");
  count.textContent =
    summary.words.toLocaleString() +
    " " +
    (summary.words === 1 ? "word" : "words");
  if (summary.target)
    count.textContent +=
      " · " +
      Math.min(100, Math.round((100 * summary.words) / summary.target)) +
      "% of goal";
  const date = document.createElement("small");
  date.textContent = summary.editedAt
    ? "Last edited " +
      new Date(summary.editedAt).toLocaleDateString(undefined, {
        dateStyle: "medium",
      })
    : "Last edited date unavailable";
  link.append(title, count, date);
  return link;
}

export function mountBookshelf(
  root: HTMLElement,
  ports: { list(): Promise<ShelfItem[]>; diagnostic(): Promise<void> },
) {
  let request = 0;
  async function refresh() {
    const current = ++request;
    root.textContent = "Loading novels…";
    try {
      const items = await ports.list();
      if (current !== request) return;
      if (!items.length) {
        root.innerHTML =
          '<a class="new" href="/writing.html?setup=first"><span aria-hidden="true">+</span>Start New Novel</a>';
        return;
      }
      root.replaceChildren(...items.map(card));
    } catch (error) {
      if (current !== request) return;
      console.error(
        "Library unavailable",
        error instanceof Error ? error.name : "Storage error",
      );
      root.innerHTML =
        '<section><p role="alert">Could not open your library. Keep your browser data intact. Check storage permissions or use a compatible version.</p><button>Retry</button> <button>Download storage diagnostic</button></section>';
      const [retry, download] = root.querySelectorAll("button");
      retry?.addEventListener("click", refresh);
      download?.addEventListener("click", async () => {
        try {
          await ports.diagnostic();
        } catch (error) {
          console.error(
            "Diagnostic failed",
            error instanceof Error ? error.name : "Storage error",
          );
          const message = root.querySelector("p");
          if (message)
            message.textContent =
              "Diagnostic failed. Check storage permissions and retry.";
        }
      });
    }
  }
  void refresh();
  return refresh;
}
