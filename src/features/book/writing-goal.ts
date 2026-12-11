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
  const growth = book.activity
    .filter((operation) => operation.date === today)
    .reduce((sum, operation) => sum + operation.after - operation.before, 0);
  const opening =
    book.goalBaseline?.date === today
      ? book.goalBaseline.words
      : total - growth;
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
