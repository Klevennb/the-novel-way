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
 * A card linking to its writing workspace. `tone` comes from the card's
 * place in the whole shelf, so filtering never changes a cover's colour.
 */
export function shelfCard(
  item: ShelfItem,
  tone: "cool" | "warm",
  displayCover: (id: string) => Promise<{ url: string } | undefined>,
) {
  const link = document.createElement("a");
  link.href = "/writing.html?entry=" + encodeURIComponent(item.id);
  const { summary } = item;
  if (!summary) {
    link.className = "unavailable";
    link.textContent = "Novel unavailable · Open recovery";
    return link;
  }
  link.dataset.tone = tone;
  const title = document.createElement("strong");
  title.textContent = shelfTitle(summary);
  const count = document.createElement("span");
  count.textContent = countText(summary.words, summary.target);
  const date = document.createElement("small");
  date.textContent = editedText(summary.editedAt);
  link.append(title, count, date);
  if (summary.coverAssetId)
    void showCover(title, summary.coverAssetId, displayCover);
  return link;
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
