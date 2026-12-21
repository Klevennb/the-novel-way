import { shelfTitle, type ShelfItem } from "./shelf-search";

const MAX_GOAL_PERCENT = 100;

function countText(words: number, target: number | null): string {
  const count = words.toLocaleString() + " " + (words === 1 ? "word" : "words");
  if (!target) return count;
  const percent = Math.min(
    MAX_GOAL_PERCENT,
    Math.round((100 * words) / target),
  );
  return count + " · " + percent + "% of goal";
}

function editedText(editedAt: string | null): string {
  if (!editedAt) return "Last edited date unavailable";
  return (
    "Last edited " +
    new Date(editedAt).toLocaleDateString(undefined, { dateStyle: "medium" })
  );
}

/**
 * A card linking to its writing workspace, with a separate actions menu so
 * the link keeps an accessible name of its own. `tone` comes from the card's
 * place in the whole shelf, so filtering never changes a cover's colour.
 */
export function shelfCard(
  item: ShelfItem,
  tone: "cool" | "warm",
  displayCover: (id: string) => Promise<{ url: string } | undefined>,
) {
  const card = document.createElement("div");
  card.className = "card";
  const link = document.createElement("a");
  link.href = "/writing.html?entry=" + encodeURIComponent(item.id);
  card.append(link);
  const { summary } = item;
  if (!summary) {
    // Unreadable entries stay on the shelf for recovery; Trash needs a
    // readable entry, so they offer no actions menu.
    link.className = "unavailable";
    link.textContent = "Novel unavailable · Open recovery";
    return card;
  }
  link.dataset.tone = tone;
  const title = document.createElement("strong");
  title.textContent = shelfTitle(summary);
  // The cover already names the link; the caption repeats it for sighted
  // readers only, so assistive technology does not hear the title twice.
  const caption = document.createElement("span");
  caption.className = "caption";
  caption.setAttribute("aria-hidden", "true");
  caption.textContent = title.textContent;
  const count = document.createElement("span");
  count.textContent = countText(summary.words, summary.target);
  const date = document.createElement("small");
  date.textContent = editedText(summary.editedAt);
  link.append(title, caption, count, date);
  card.append(cardMenu(item.id, shelfTitle(summary)));
  if (summary.coverAssetId)
    void showCover(title, summary.coverAssetId, displayCover);
  return card;
}

function cardMenu(entryId: string, title: string) {
  const menu = document.createElement("div");
  menu.className = "card-menu";
  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.dataset.action = "menu";
  toggle.dataset.entry = entryId;
  toggle.setAttribute("aria-expanded", "false");
  toggle.setAttribute("aria-label", "Actions for " + title);
  toggle.innerHTML = '<span aria-hidden="true">⋯</span>';
  const actions = document.createElement("div");
  actions.id = "actions-" + entryId;
  actions.hidden = true;
  toggle.setAttribute("aria-controls", actions.id);
  const trash = document.createElement("button");
  trash.type = "button";
  trash.dataset.action = "trash";
  trash.dataset.entry = entryId;
  trash.dataset.title = title;
  trash.textContent = "Move to Trash";
  actions.append(trash);
  menu.append(toggle, actions);
  return menu;
}

async function showCover(
  title: HTMLElement,
  id: string,
  displayCover: (id: string) => Promise<{ url: string } | undefined>,
) {
  try {
    const source = await displayCover(id);
    if (!source) return;
    const image = new Image();
    image.alt = "";
    image.src = source.url;
    await image.decode();
    const text = document.createElement("span");
    text.textContent = title.textContent;
    title.replaceChildren(image, text);
    title.className = "custom-cover";
  } catch (error) {
    console.warn(
      "Using title cover",
      error instanceof Error ? error.name : "Image unavailable",
    );
  }
}
