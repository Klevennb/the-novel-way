import type { ManuscriptDocument } from "./document";
import { readPastedHtml } from "./paste-html";
import type { PasteRemoval } from "./paste-style";
import { documentSchema } from "./validation";

export type { PasteRemoval } from "./paste-style";

export function plainTextPaste(text: string): ManuscriptDocument {
  return {
    version: 1,
    blocks: text
      .replace(/\r\n?/g, "\n")
      .split("\n")
      .map((line) => ({
        id: crypto.randomUUID(),
        kind: "paragraph",
        runs: line ? [{ text: line, marks: [] }] : [],
      })),
  };
}

/** What the clipboard held when the author pasted. */
export interface PastedClipboard {
  html: string;
  text: string;
  /** Files on the clipboard, such as a copied picture. */
  files: number;
}

export type PasteResult =
  /** The paste with the formatting the manuscript keeps. */
  | { kind: "formatted"; document: ManuscriptDocument; removed: PasteRemoval[] }
  /** The formatting could not be read, so only the plain text is offered. */
  | { kind: "plain"; document: ManuscriptDocument }
  /**
   * Footnotes, citations or pictures copied from a manuscript: a paste
   * would re-create or drop them, so the author decides (ADR 0038).
   */
  | { kind: "decision"; text: string };

/** Markup this editor puts on the clipboard for its own markers and pictures. */
const MANUSCRIPT_ONLY =
  "sup[data-footnote-id], figure[data-block-id], .picture-placeholder[data-block-id]";

const hasText = (document: ManuscriptDocument) =>
  document.blocks.some(
    (block) =>
      "runs" in block &&
      block.runs.some((run) => "text" in run && /\S/.test(run.text)),
  );

/**
 * Read a paste as manuscript content. Formatting the manuscript supports is
 * kept and the rest is named, never silently dropped; text the formatting
 * cannot be read from is pasted plain instead, never in part.
 */
export function readPaste(clipboard: PastedClipboard): PasteResult {
  const pictures: PasteRemoval[] = clipboard.files ? ["pictures"] : [];
  if (!clipboard.html)
    return {
      kind: "formatted",
      document: plainTextPaste(clipboard.text),
      removed: pictures,
    };
  try {
    const source = new DOMParser().parseFromString(clipboard.html, "text/html");
    if (source.querySelector(MANUSCRIPT_ONLY))
      return { kind: "decision", text: clipboard.text };
    const { blocks, removed } = readPastedHtml(source.body);
    const document = documentSchema.parse({ version: 1, blocks });
    if (!hasText(document) && /\S/.test(clipboard.text))
      throw new Error("The pasted formatting held none of the pasted text.");
    return {
      kind: "formatted",
      document,
      removed: [...new Set([...removed, ...pictures])],
    };
  } catch (error) {
    // For diagnosis; the author is told the paste lost its formatting.
    console.warn("Pasted formatting could not be read.", error);
    return { kind: "plain", document: plainTextPaste(clipboard.text) };
  }
}
