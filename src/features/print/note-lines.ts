import type { PrintTextRun } from "./print-notes";

type Marks = PrintTextRun["marks"];
/** The printed width of `text` in points, at entry size, with `marks`. */
export type Measure = (text: string, marks: Marks) => number;
/** One printed line of an entry. */
export type NoteLine = PrintTextRun[];

/**
 * Lines are filled to this share of the measured width, so a line never
 * wraps again when the renderer's kerning differs slightly from ours.
 */
const WIDTH_SLACK = 0.97;
/** Characters a long web address or word may break after. */
const SOFT_BREAKS = new Set(["/", ".", "-", "?", "&", "=", "_", "#", ","]);

interface Word {
  text: string;
  marks: Marks;
}

function words(paragraph: readonly PrintTextRun[]): Word[][] {
  // Each word is a list of pieces, so marks can change within a word.
  const result: Word[][] = [];
  let current: Word[] = [];
  for (const run of paragraph)
    for (const part of run.text.split(/(\s+)/)) {
      if (!part) continue;
      if (/^\s+$/.test(part)) {
        if (current.length) result.push(current);
        current = [];
      } else current.push({ text: part, marks: run.marks });
    }
  if (current.length) result.push(current);
  return result;
}

/** Break a word too long for any line into pieces that each fit. */
function splitWord(word: Word[], width: number, measure: Measure): Word[][] {
  const pieces: Word[][] = [];
  let piece: Word[] = [];
  let used = 0;
  for (const part of word)
    for (const character of part.text) {
      const advance = measure(character, part.marks);
      if (used + advance > width && used > 0) {
        const cut = softCut(piece);
        pieces.push(cut.before);
        piece = cut.after;
        used = piece.reduce(
          (sum, item) => sum + measure(item.text, item.marks),
          0,
        );
      }
      appendText(piece, character, part.marks);
      used += advance;
    }
  if (piece.length) pieces.push(piece);
  return pieces;
}

/** Move the characters after the last soft break onto the next piece. */
function softCut(piece: Word[]): { before: Word[]; after: Word[] } {
  const characters = piece.flatMap((part) =>
    [...part.text].map((character) => ({ character, marks: part.marks })),
  );
  let index = characters.length;
  while (index > 0 && !SOFT_BREAKS.has(characters[index - 1]?.character ?? ""))
    index--;
  if (index <= 0) return { before: piece, after: [] };
  const before: Word[] = [];
  const after: Word[] = [];
  characters.forEach((item, position) =>
    appendText(position < index ? before : after, item.character, item.marks),
  );
  return { before, after };
}

function appendText(target: Word[], text: string, marks: Marks): void {
  const last = target.at(-1);
  if (last && last.marks.join() === marks.join()) last.text += text;
  else target.push({ text, marks: [...marks] });
}

const wordWidth = (word: Word[], measure: Measure) =>
  word.reduce((sum, part) => sum + measure(part.text, part.marks), 0);

/**
 * Fill lines greedily, word by word, breaking only between words except
 * where a single word is wider than a line. Every character of the entry is
 * kept, in order; only runs of white space become single spaces.
 */
export function noteLines(
  paragraphs: readonly (readonly PrintTextRun[])[],
  width: number,
  measure: Measure,
): NoteLine[] {
  const limit = width * WIDTH_SLACK;
  const lines: NoteLine[] = [];
  for (const paragraph of paragraphs) {
    let line: Word[] = [];
    let used = 0;
    const flush = () => {
      lines.push(line.length ? line : [{ text: " ", marks: [] }]);
      line = [];
      used = 0;
    };
    for (const word of words(paragraph)) {
      const pieces =
        wordWidth(word, measure) > limit
          ? splitWord(word, limit, measure)
          : [word];
      pieces.forEach((piece, index) => {
        const advance = wordWidth(piece, measure);
        const marks = piece[0]?.marks ?? [];
        // The pieces of one long word continue on new lines without spaces.
        let space = line.length ? measure(" ", marks) : 0;
        if (line.length && (index > 0 || used + space + advance > limit)) {
          flush();
          space = 0;
        }
        if (space) appendText(line, " ", marks);
        for (const part of piece) appendText(line, part.text, part.marks);
        used += space + advance;
      });
    }
    flush();
  }
  return lines;
}
