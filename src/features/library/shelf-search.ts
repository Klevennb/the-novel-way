import type { CatalogSummary } from "./catalog-summary";

/** One bookshelf card: a validated summary, or null for a recoverable entry. */
export interface ShelfItem {
  id: string;
  summary: CatalogSummary | null;
  lastOpenedAt: string | null;
}

const UNTITLED = "Untitled novel";

/** The title a card displays, so search matches what the author sees. */
export function shelfTitle(summary: CatalogSummary): string {
  return summary.title.trim() || UNTITLED;
}

/**
 * Locale-independent folding: compatibility forms, case and runs of
 * whitespace compare equal. Accents remain significant.
 */
export function foldSearchText(value: string): string {
  return value.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();
}

function matches(summary: CatalogSummary, query: string): boolean {
  return [shelfTitle(summary), summary.author].some((field) =>
    foldSearchText(field).includes(query),
  );
}

/**
 * Filter cards by title or author, keeping their given (recency) order.
 * An empty query keeps every card, including unavailable entries, which
 * have no readable title or author to match.
 */
export function filterShelf(
  items: readonly ShelfItem[],
  query: string,
): ShelfItem[] {
  const folded = foldSearchText(query);
  if (!folded) return [...items];
  return items.filter(
    (item) => item.summary !== null && matches(item.summary, folded),
  );
}

/** Text for the polite status region after the query or results change. */
export function searchAnnouncement(
  query: string,
  matchCount: number,
  total: number,
): string {
  const shown = query.trim();
  const novels = (count: number) =>
    count + (count === 1 ? " novel" : " novels");
  if (!foldSearchText(shown))
    return total
      ? (total === 1 ? "Showing " : "Showing all ") + novels(total)
      : "";
  if (!matchCount) return `No novels match “${shown}”.`;
  return `${novels(matchCount)} ${matchCount === 1 ? "matches" : "match"} “${shown}”.`;
}
