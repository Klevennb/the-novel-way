import { countWords } from "../manuscript/content";
import {
  orderedChapters,
  reportingDate,
  type WritingBook,
} from "./writing-book";

export type GoalSummary =
  | { kind: "none" }
  | { kind: "upcoming"; start: string; remaining: number }
  | { kind: "complete"; remaining: 0 }
  | { kind: "overdue"; remaining: number }
  | { kind: "active"; remaining: number; dailyTarget: number };

/** Calendar arithmetic uses UTC dates, never elapsed hours in the reporting zone. */
export function inclusiveDays(start: string, end: string): number {
  return Math.round((Date.parse(end) - Date.parse(start)) / 86_400_000) + 1;
}

export function manuscriptWords(book: WritingBook): number {
  return orderedChapters(book).reduce(
    (sum, chapter) => sum + countWords(chapter.document),
    0,
  );
}

/**
 * The manuscript's words when today began: the goal's baseline when the goal
 * was saved today, otherwise the total before today's dated net changes.
 */
function openingWords(book: WritingBook, today: string, total: number) {
  if (book.goalBaseline?.date === today) return book.goalBaseline.words;
  return total - netGrowth(book, today);
}

function netGrowth(book: WritingBook, date: string) {
  return book.activity
    .filter((operation) => operation.date === date)
    .reduce((sum, operation) => sum + operation.after - operation.before, 0);
}

/** Today's words, net of deletions. */
export interface TodaysWords {
  /** Since the day began, as the Writing progress page counts them. */
  written: number;
  /** Since today's suggested target was set: what it is measured against. */
  towardTarget: number;
}

export function todaysWords(book: WritingBook, now: string): TodaysWords {
  const today = reportingDate(now, book.reportingTimeZone);
  const total = manuscriptWords(book);
  return {
    written: netGrowth(book, today),
    towardTarget: total - openingWords(book, today, total),
  };
}

/** Reconstruct the day's opening count from the canonical, dated net changes. */
export function goalSummary(book: WritingBook, now: string): GoalSummary {
  if (!book.goal) return { kind: "none" };
  const today = reportingDate(now, book.reportingTimeZone);
  const total = manuscriptWords(book);
  const remaining = Math.max(0, book.goal.target - total);
  if (!remaining) return { kind: "complete", remaining: 0 };
  if (today < book.goal.start)
    return { kind: "upcoming", start: book.goal.start, remaining };
  if (today > book.goal.end) return { kind: "overdue", remaining };
  const opening = openingWords(book, today, total);
  return {
    kind: "active",
    remaining,
    dailyTarget: Math.ceil(
      Math.max(0, book.goal.target - opening) /
        inclusiveDays(today, book.goal.end),
    ),
  };
}

export function goalMessage(summary: GoalSummary): string {
  switch (summary.kind) {
    case "none":
      return "No writing goal. Daily writing activity is still tracked.";
    case "upcoming":
      return `Your writing goal begins ${summary.start}.`;
    case "complete":
      return "Writing goal complete!";
    case "overdue":
      return `${summary.remaining.toLocaleString("en-US")} words remain after the goal's end date. Revise the goal dates to continue.`;
    case "active":
      return `Today's suggested target: ${summary.dailyTarget.toLocaleString("en-US")} ${summary.dailyTarget === 1 ? "word" : "words"}. ${summary.remaining.toLocaleString("en-US")} words remain.`;
  }
}

const words = (count: number) => count.toLocaleString("en-US");

/**
 * The quiet line near the text, such as "60 words today · 1,607 left today".
 * It follows the same goal rules as the Writing goal section.
 */
export function goalLineText(summary: GoalSummary, today: TodaysWords): string {
  const count = today.written;
  const written = `${words(count)} ${count === 1 ? "word" : "words"} today`;
  switch (summary.kind) {
    case "none":
      return written;
    case "upcoming":
      return `${written} · goal begins ${summary.start}`;
    case "complete":
      return `${written} · goal complete`;
    case "overdue":
      return `${written} · ${words(summary.remaining)} left after the goal's end date`;
    case "active": {
      const left = summary.dailyTarget - today.towardTarget;
      return left > 0
        ? `${written} · ${words(left)} left today`
        : `${written} · today's target reached`;
    }
  }
}
