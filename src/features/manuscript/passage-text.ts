import {
  isFootnote,
  type InlineRun,
  type ManuscriptDocument,
} from "./document";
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

function blockRuns(
  document: ManuscriptDocument,
  index: number,
): readonly InlineRun[] | undefined {
  const block = document.blocks[index];
  return block && "runs" in block ? block.runs : undefined;
}

const sizeOf = (run: InlineRun) => (isFootnote(run) ? 1 : run.text.length);

/** Positions in a block: one per UTF-16 code unit and one per marker. */
const lengthOf = (runs: readonly InlineRun[]) =>
  runs.reduce((total, run) => total + sizeOf(run), 0);

/** Prose between two block positions; footnote markers add no text. */
function sliceProse(
  runs: readonly InlineRun[],
  from: number,
  to = Infinity,
): string {
  let at = 0;
  let text = "";
  for (const run of runs) {
    if (!isFootnote(run))
      text += run.text.slice(Math.max(0, from - at), Math.max(0, to - at));
    at += sizeOf(run);
  }
  return text;
}

/**
 * Resolve a range against canonical content. Returns undefined when either
 * end is missing, out of bounds, outside a text block, or the range is
 * reversed. Offsets count UTF-16 code units plus one position for each
 * footnote marker, as the editor does.
 */
export function resolvePassage(
  document: ManuscriptDocument,
  from: Position,
  to: Position,
): ResolvedPassage | undefined {
  const start = document.blocks.findIndex((block) => block.id === from.blockId);
  const end = document.blocks.findIndex((block) => block.id === to.blockId);
  const first = blockRuns(document, start);
  const last = blockRuns(document, end);
  if (first === undefined || last === undefined || start > end) return;
  if (from.offset > lengthOf(first) || to.offset > lengthOf(last)) return;
  if (start === end && from.offset > to.offset) return;
  const slices: string[] = [];
  for (let index = start; index <= end; index++) {
    const runs = blockRuns(document, index);
    if (runs === undefined) continue;
    slices.push(
      sliceProse(
        runs,
        index === start ? from.offset : 0,
        index === end ? to.offset : Infinity,
      ),
    );
  }
  return {
    text: slices.join(PASSAGE_BLOCK_SEPARATOR),
    hasContent: slices.some((slice) => slice.length > 0),
    context: contextOf(
      sliceProse(first, 0, from.offset),
      sliceProse(last, to.offset),
    ),
  };
}
