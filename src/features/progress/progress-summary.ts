import {
  allChapters,
  orderedChapters,
  reportingDate,
  type WritingBook,
} from "../book";
import { countWords } from "../manuscript/content";

export interface DailyGrowth {
  date: string;
  writing: number;
  adjustments: number;
  net: number;
}
export interface ChapterGrowth extends DailyGrowth {
  chapterId: string;
  title: string;
  kind:
    "writing" | "chapter-removed" | "chapter-restored" | "chapter-recovered";
}
export interface ProgressSummary {
  totalWords: number;
  today: string;
  todayGrowth: number;
  reportingTimeZone: string;
  chapters: {
    id: string;
    title: string;
    words: number;
    status: string;
    target: number | null;
  }[];
  daily: DailyGrowth[];
  history: ChapterGrowth[];
}

/** Project validated saved history; never infer writing from imported totals. */
export function progressSummary(
  book: WritingBook,
  now: string,
): ProgressSummary {
  const titles = new Map(
    allChapters(book).map((chapter) => [chapter.id, chapter.title]),
  );
  const daily = new Map<string, DailyGrowth>();
  const history = new Map<string, ChapterGrowth>();
  for (const operation of book.activity) {
    const kind = operation.kind ?? "writing";
    const delta = operation.after - operation.before;
    if (kind === "writing" && delta === 0) continue;
    const day = daily.get(operation.date) ?? {
      date: operation.date,
      writing: 0,
      adjustments: 0,
      net: 0,
    };
    const key = JSON.stringify([operation.date, operation.chapterId, kind]);
    const chapter = history.get(key) ?? {
      date: operation.date,
      chapterId: operation.chapterId,
      title:
        operation.chapterTitle ??
        titles.get(operation.chapterId) ??
        "Untitled chapter",
      kind,
      writing: 0,
      adjustments: 0,
      net: 0,
    };
    const field = kind === "writing" ? "writing" : "adjustments";
    day[field] += delta;
    day.net += delta;
    chapter[field] += delta;
    chapter.net += delta;
    if (operation.chapterTitle !== undefined)
      chapter.title = operation.chapterTitle;
    daily.set(day.date, day);
    history.set(key, chapter);
  }
  const today = reportingDate(now, book.reportingTimeZone);
  const chapters = orderedChapters(book).map((chapter, index) => ({
    id: chapter.id,
    title: chapter.title.trim() || `Untitled chapter ${index + 1}`,
    words: countWords(chapter.document),
    status: chapter.status ?? "Not started",
    target: chapter.wordTarget ?? null,
  }));
  return {
    totalWords: chapters.reduce((total, chapter) => total + chapter.words, 0),
    today,
    todayGrowth: daily.get(today)?.net ?? 0,
    reportingTimeZone: book.reportingTimeZone,
    chapters,
    daily: [...daily.values()].sort((a, b) => a.date.localeCompare(b.date)),
    history: [...history.values()].sort((a, b) => a.date.localeCompare(b.date)),
  };
}

export const growthLabel = (kind: ChapterGrowth["kind"]): string => {
  switch (kind) {
    case "writing":
      return "Text changes (net)";
    case "chapter-removed":
      return "Chapter removed (structural adjustment)";
    case "chapter-restored":
      return "Chapter restored (structural adjustment)";
    case "chapter-recovered":
      return "Chapter recovered from a restore point (recovery adjustment)";
  }
};
export const signedWords = (value: number): string =>
  value > 0
    ? `+${value.toLocaleString("en-US")}`
    : value.toLocaleString("en-US");
