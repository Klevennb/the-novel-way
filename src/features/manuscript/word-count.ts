import { proseOf, type ManuscriptDocument } from "./document";

export const WORD_COUNT_VERSION = 1;

// Version 1 counts contiguous Unicode letters/numerals with combining marks.
// Internal apostrophes and hyphens join a word; emoji and punctuation do not.
// Unspaced scripts count each contiguous sequence, independently of host ICU.
export function countWords(document: ManuscriptDocument): number {
  return document.blocks.reduce((total, block) => {
    // Footnote markers and their text never count; prose around a marker
    // joins as if the marker were absent.
    const text = block.kind === "picture" ? block.caption : proseOf(block);
    return (
      total +
      (text
        .replace(/[0-9#*]\uFE0F?\u20E3/gu, " ")
        .match(
          /[\p{L}\p{N}][\p{L}\p{N}\p{M}]*(?:['’\-‐‑][\p{L}\p{N}][\p{L}\p{N}\p{M}]*)*/gu,
        )?.length ?? 0)
    );
  }, 0);
}
