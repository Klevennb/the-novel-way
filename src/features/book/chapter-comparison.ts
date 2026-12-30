import { diffArrays } from "diff";
import {
  proseRuns,
  type ManuscriptDocument,
  type TextRun,
} from "../manuscript/content";

export interface ComparedRun extends TextRun {
  changed: boolean;
}

// Bound the edit search so even unrelated chapters can be recovered promptly.
const MAX_EDITS = 1000;

function tokens(document?: ManuscriptDocument): TextRun[] {
  const words: TextRun[] = [];
  document?.blocks.forEach((block, index) => {
    if (index) words.push({ text: "\n", marks: [] });
    if (!("runs" in block)) return;
    // A marker can split a word into separate runs without changing it.
    const prose: ComparedRun[] = [];
    append(prose, proseRuns(block.runs), false);
    for (const { text, marks } of prose) {
      for (const [part] of text.matchAll(/[\p{L}\p{M}\p{N}]+|[^\S\n]+|./gsu))
        words.push({ text: part, marks });
    }
  });
  return words;
}

function sameStyle(left: TextRun, right: TextRun) {
  return (
    left.marks.length === right.marks.length &&
    left.marks.every((mark) => right.marks.includes(mark))
  );
}

function append(side: ComparedRun[], words: TextRun[], changed: boolean) {
  for (const word of words) {
    const last = side.at(-1);
    if (last && last.changed === changed && sameStyle(last, word))
      last.text += word.text;
    else side.push({ ...word, changed });
  }
}

export function compareChapters(
  committed?: ManuscriptDocument,
  local?: ManuscriptDocument,
) {
  const before = tokens(committed);
  const after = tokens(local);
  const changes = diffArrays(before, after, {
    maxEditLength: MAX_EDITS,
    comparator: (a, b) => a.text === b.text && sameStyle(a, b),
  });
  const saved: ComparedRun[] = [];
  const draft: ComparedRun[] = [];
  if (!changes) {
    append(saved, before, true);
    append(draft, after, true);
  } else {
    for (const change of changes) {
      if (!change.added) append(saved, change.value, change.removed);
      if (!change.removed) append(draft, change.value, change.added);
    }
  }
  return { saved, draft, coarse: !changes };
}
