import type { ManuscriptDocument } from "./document";

export const WORD_COUNT_VERSION = 1;

// Version 1 counts contiguous Unicode letters/numerals with combining marks.
// Internal apostrophes and hyphens join a word; emoji and punctuation do not.
// Unspaced scripts count each contiguous sequence, independently of host ICU.
export function countWords(document: ManuscriptDocument): number {
  return document.blocks.reduce((total, block) => {
    const text =
      "runs" in block
        ? block.runs.map((run) => run.text).join("")
        : block.kind === "picture"
          ? block.caption
          : "";
    return (
      total +
      (text.match(
        /[\p{L}\p{N}][\p{L}\p{N}\p{M}]*(?:['’\-‐‑][\p{L}\p{N}][\p{L}\p{N}\p{M}]*)*/gu,
      )?.length ?? 0)
    );
  }, 0);
}
