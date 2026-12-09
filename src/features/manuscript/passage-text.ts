import type { ManuscriptDocument } from "./document";
import type { PassageContext, Position } from "./notes";

/** Separator placed between text blocks in excerpts, matching the editor. */
export const PASSAGE_BLOCK_SEPARATOR = "\n";
/** Longest retained excerpt, in code points, before eliding its middle. */
export const PASSAGE_EXCERPT_LIMIT = 240;
/** Code points of surrounding text retained on each side of a passage. */
export const PASSAGE_CONTEXT_LIMIT = 60;
const ELLIPSIS = "…";

/** Bound an excerpt without splitting surrogate pairs. */
export function excerptOf(text: string): string {
  const points = Array.from(text);
  if (points.length <= PASSAGE_EXCERPT_LIMIT) return text;
  const kept = PASSAGE_EXCERPT_LIMIT - 1;
  const tail = Math.floor(kept / 2);
  return [
    ...points.slice(0, kept - tail),
    ELLIPSIS,
    ...points.slice(points.length - tail),
  ].join("");
}

export function contextOf(before: string, after: string): PassageContext {
  const prior = Array.from(before);
  return {
    before: prior
      .slice(Math.max(0, prior.length - PASSAGE_CONTEXT_LIMIT))
      .join(""),
    after: Array.from(after).slice(0, PASSAGE_CONTEXT_LIMIT).join(""),
  };
}

export interface ResolvedPassage {
  /** Passage text with blocks joined by the passage separator. */
  text: string;
  /** Whether the passage contains any characters, ignoring block joins. */
  hasContent: boolean;
  context: PassageContext;
}

function blockText(document: ManuscriptDocument, index: number) {
  const block = document.blocks[index];
  return block && "runs" in block
    ? block.runs.map((run) => run.text).join("")
    : undefined;
}

/**
 * Resolve a range against canonical content. Returns undefined when either
 * end is missing, out of bounds, outside a text block, or the range is
 * reversed. Offsets count UTF-16 code units, as the editor does.
 */
export function resolvePassage(
  document: ManuscriptDocument,
  from: Position,
  to: Position,
): ResolvedPassage | undefined {
  const start = document.blocks.findIndex((block) => block.id === from.blockId);
  const end = document.blocks.findIndex((block) => block.id === to.blockId);
  const first = blockText(document, start);
  const last = blockText(document, end);
  if (first === undefined || last === undefined || start > end) return;
  if (from.offset > first.length || to.offset > last.length) return;
  if (start === end && from.offset > to.offset) return;
  const slices: string[] = [];
  for (let index = start; index <= end; index++) {
    const text = blockText(document, index);
    if (text === undefined) continue;
    slices.push(
      text.slice(
        index === start ? from.offset : 0,
        index === end ? to.offset : text.length,
      ),
    );
  }
  return {
    text: slices.join(PASSAGE_BLOCK_SEPARATOR),
    hasContent: slices.some((slice) => slice.length > 0),
    context: contextOf(first.slice(0, from.offset), last.slice(to.offset)),
  };
}
