import type { WritingGoal } from "./onboarding";
import type { WritingChapter } from "./writing-book";

export type ChapterStatus = NonNullable<WritingChapter["status"]>;

/**
 * What a page form's entries mean against the stored book. Forms save
 * themselves: entries equal to the stored values are no change, valid
 * entries are applied at once, and only invalid ones wait in the form.
 */
export type FormDraft<T> =
  | { kind: "unchanged" }
  | { kind: "apply"; value: T }
  | { kind: "invalid"; problem: string };

const unchanged = { kind: "unchanged" } as const;
const invalid = (problem: string) => ({ kind: "invalid", problem }) as const;
const WHOLE_NUMBER = /^\d+$/;

/** A whole number above zero, as typed; undefined if it is not one. */
function positiveWhole(raw: string): number | undefined {
  const text = raw.trim();
  if (!WHOLE_NUMBER.test(text)) return undefined;
  const value = Number(text);
  return value > 0 && Number.isSafeInteger(value) ? value : undefined;
}

export interface Metadata {
  title: string;
  author: string;
}

export function metadataDraft(
  stored: Metadata,
  entered: Metadata,
): FormDraft<Metadata> {
  const value = { title: entered.title.trim(), author: entered.author.trim() };
  if (value.title === stored.title && value.author === stored.author)
    return unchanged;
  if (!value.title) return invalid("Enter a book title.");
  return { kind: "apply", value };
}

export interface GoalEntries {
  target: string;
  start: string;
  end: string;
}

const sameGoal = (a: WritingGoal | null, b: WritingGoal) =>
  !!a && a.target === b.target && a.start === b.start && a.end === b.end;

/**
 * Emptying every field is not a way to remove a goal: that stays the
 * explicit Remove writing goal, so a goal is never lost to a slip.
 */
export function goalDraft(
  stored: WritingGoal | null,
  entered: GoalEntries,
): FormDraft<WritingGoal> {
  const { start, end } = entered;
  const blank = !entered.target.trim() && !start && !end;
  if (blank && !stored) return unchanged;
  const target = positiveWhole(entered.target);
  if (target === undefined)
    return invalid("Enter a whole number of words above zero.");
  if (!start || !end) return invalid("Enter a start date and an end date.");
  if (end < start)
    return invalid("The end date must be on or after the start date.");
  const value = { target, start, end };
  return sameGoal(stored, value) ? unchanged : { kind: "apply", value };
}

export interface ChapterDetails {
  title: string;
  status: ChapterStatus;
  wordTarget: number | null;
}
export interface ChapterEntries {
  title: string;
  status: ChapterStatus;
  wordTarget: string;
}

export function chapterDetailsDraft(
  stored: ChapterDetails,
  entered: ChapterEntries,
): FormDraft<ChapterDetails> {
  const title = entered.title.trim();
  const typedTarget = entered.wordTarget.trim();
  const wordTarget = typedTarget === "" ? null : positiveWhole(typedTarget);
  if (
    title === stored.title &&
    entered.status === stored.status &&
    wordTarget === stored.wordTarget
  )
    return unchanged;
  if (!title) return invalid("Enter a chapter title.");
  if (wordTarget === undefined)
    return invalid(
      "Enter a whole word target above zero, or leave the target empty.",
    );
  return {
    kind: "apply",
    value: { title, status: entered.status, wordTarget },
  };
}
