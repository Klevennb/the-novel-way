import type { PasteRemoval, PasteResult } from "../manuscript";

/** What each kind of left-out formatting is called, in the order named. */
const NAMES: [PasteRemoval, string][] = [
  ["styling", "fonts and colors"],
  ["underlining", "underlining"],
  ["strikethrough", "strikethrough"],
  ["links", "links"],
  ["lists", "list formatting"],
  ["tables", "table layout"],
  ["small-headings", "heading levels below 3"],
  ["hidden-text", "hidden text"],
  ["other", "other formatting"],
  ["pictures", "pictures"],
];
const PICTURES_ADVICE = "Add pictures from the Pictures panel.";

const pastedText = (result: PasteResult) =>
  result.kind !== "decision" &&
  result.document.blocks.some(
    (block) =>
      "runs" in block &&
      block.runs.some((run) => "text" in run && /\S/.test(run.text)),
  );

/**
 * The brief note shown after a paste, or "" when nothing needs saying.
 * It names what the manuscript left out without asking anything.
 */
export function pasteNotice(result: PasteResult): string {
  if (result.kind === "decision") return "";
  if (result.kind === "plain")
    return pastedText(result)
      ? "The formatting couldn’t be read, so the text was pasted without it."
      : "Nothing was pasted: the clipboard’s contents couldn’t be read.";
  const removed = new Set(result.removed);
  if (!pastedText(result))
    return removed.has("pictures")
      ? `Pictures can’t be pasted into the text. ${PICTURES_ADVICE}`
      : "";
  const left = NAMES.filter(([kind]) => removed.has(kind)).map(
    ([, name]) => name,
  );
  if (!left.length) return "";
  const advice = removed.has("pictures") ? ` ${PICTURES_ADVICE}` : "";
  return `Pasted. Left out: ${left.join(", ")}.${advice}`;
}
