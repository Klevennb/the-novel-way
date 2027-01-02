/**
 * How pasted HTML elements read as manuscript emphasis, and what visible
 * formatting they carry that the manuscript does not keep. Word processors
 * mark emphasis both with tags and with inline styles, and wrap whole
 * pastes in tags whose style cancels them (Google Docs wraps everything in
 * `<b style="font-weight:normal">`), so a tag alone does not decide.
 */

/** Formatting a paste carried that the manuscript left out. */
export type PasteRemoval =
  | "styling"
  | "underlining"
  | "strikethrough"
  | "links"
  | "lists"
  | "tables"
  | "pictures"
  | "hidden-text"
  | "small-headings"
  | "other";

export interface EmphasisState {
  bold: boolean;
  italic: boolean;
}

/** An element's inline style declarations, by lowercase property name. */
export function declarations(element: Element): Map<string, string> {
  const styles = new Map<string, string>();
  for (const declaration of (element.getAttribute("style") ?? "").split(";")) {
    const colon = declaration.indexOf(":");
    if (colon < 0) continue;
    const property = declaration.slice(0, colon).trim().toLowerCase();
    const value = declaration
      .slice(colon + 1)
      .trim()
      .toLowerCase();
    if (property) styles.set(property, value);
  }
  return styles;
}

/** The lightest CSS weight that reads as bold. */
const BOLD_WEIGHT = 600;

function weightIsBold(value: string): boolean | undefined {
  if (value === "bold" || value === "bolder") return true;
  if (value === "normal" || value === "lighter") return false;
  const weight = Number(value);
  return Number.isFinite(weight) ? weight >= BOLD_WEIGHT : undefined;
}

function styleIsItalic(value: string): boolean | undefined {
  if (value === "italic" || value.startsWith("oblique")) return true;
  return value === "normal" ? false : undefined;
}

/** The emphasis an element gives its text, from its tag and then its style. */
export function emphasisOf(
  element: Element,
  styles: Map<string, string>,
  inherited: EmphasisState,
): EmphasisState {
  const name = element.localName;
  const tagBold = name === "b" || name === "strong";
  const tagItalic = name === "i" || name === "em";
  const weight = styles.get("font-weight");
  const style = styles.get("font-style");
  return {
    bold:
      (weight === undefined ? undefined : weightIsBold(weight)) ??
      (tagBold || inherited.bold),
    italic:
      (style === undefined ? undefined : styleIsItalic(style)) ??
      (tagItalic || inherited.italic),
  };
}

/** Text the source shows nobody; Word marks hidden text `mso-hide:all`. */
export function isHidden(styles: Map<string, string>): boolean {
  return (
    styles.get("display") === "none" ||
    styles.get("visibility") === "hidden" ||
    styles.get("mso-hide") === "all"
  );
}

/** Word's list bullet or number, which Word asks readers to ignore. */
export const isListMarker = (styles: Map<string, string>) =>
  styles.get("mso-list") === "ignore";

const STYLING = [
  "font",
  "font-family",
  "font-size",
  "color",
  "background",
  "background-color",
  "mso-highlight",
];
const OTHER_INLINE = new Set([
  "sup",
  "sub",
  "code",
  "kbd",
  "samp",
  "mark",
  "small",
  "big",
  "tt",
]);

/** Visible formatting an element applies that the manuscript leaves out. */
export function removalsOf(
  element: Element,
  styles: Map<string, string>,
): PasteRemoval[] {
  const name = element.localName;
  const removed: PasteRemoval[] = [];
  const decoration = `${styles.get("text-decoration") ?? ""} ${styles.get("text-decoration-line") ?? ""}`;
  if (name === "u" || name === "ins" || decoration.includes("underline"))
    removed.push("underlining");
  if (
    name === "s" ||
    name === "strike" ||
    name === "del" ||
    decoration.includes("line-through")
  )
    removed.push("strikethrough");
  if (name === "font" || STYLING.some((property) => styles.has(property)))
    removed.push("styling");
  if (name === "a" && element.hasAttribute("href")) removed.push("links");
  if (["ul", "ol", "li"].includes(name) || styles.has("mso-list"))
    removed.push("lists");
  if (["table", "td", "th"].includes(name)) removed.push("tables");
  if (["h4", "h5", "h6"].includes(name)) removed.push("small-headings");
  if (OTHER_INLINE.has(name)) removed.push("other");
  return removed;
}
