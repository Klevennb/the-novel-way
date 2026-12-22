/**
 * How a book labels its footnote markers and citation references. Labels
 * are derived from a marker's position in its chapter, never stored.
 */
export type MarkerStyle = "numbers" | "symbols";

export const DEFAULT_MARKER_STYLE: MarkerStyle = "numbers";

/** The traditional symbol order; later markers repeat these. */
export const MARKER_SYMBOLS = ["*", "†", "‡", "§"] as const;

/**
 * The label for the marker at `number` (from 1) in its chapter: the number
 * itself, or a symbol repeated once per pass through the sequence, so the
 * fifth marker is ** and the ninth is ***.
 */
export function markerLabel(number: number, style: MarkerStyle): string {
  if (!Number.isSafeInteger(number) || number < 1)
    throw new RangeError("Marker numbers start at 1.");
  if (style === "numbers") return String(number);
  const index = number - 1;
  const symbol = MARKER_SYMBOLS[index % MARKER_SYMBOLS.length] ?? "*";
  return symbol.repeat(Math.floor(index / MARKER_SYMBOLS.length) + 1);
}
