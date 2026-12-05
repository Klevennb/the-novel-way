import { savedWritingBookSchema } from "./writing-validation";
import { countWords } from "../manuscript/content";
import {
  orderedChapters,
  reportingDate,
  type WritingBook,
  type WritingPorts,
  type WritingChapter,
} from "./writing-book";

export type ChapterCommand =
  | { kind: "create"; title: string }
  | { kind: "remove" | "restore"; id: string }
  | { kind: "create-group"; title: string }
  | { kind: "assign-group"; id: string; groupId: string | null }
  | { kind: "move"; id: string; direction: "up" | "down" }
  | {
      kind: "update";
      id: string;
      title: string;
      status: NonNullable<WritingChapter["status"]>;
      wordTarget: number | null;
    };

function withOrder(book: WritingBook, chapters: WritingChapter[]): WritingBook {
  return {
    ...book,
    chapter: chapters[0] ?? null,
    remainingChapters: chapters.slice(1),
  };
}

function applyChapterCommand(
  book: WritingBook,
  command: ChapterCommand,
  ports: WritingPorts,
): WritingBook {
  const chapters = orderedChapters(book);
  if (command.kind === "create-group") {
    const title = command.title.trim();
    if (!title) throw new Error("Enter an act title.");
    return {
      ...book,
      groups: [...book.groups, { id: ports.id(), title, chapterIds: [] }],
    };
  }
  if (command.kind === "create") {
    const title = command.title.trim();
    if (!title) throw new Error("Enter a chapter title.");
    return withOrder(book, [
      ...chapters,
      {
        id: ports.id(),
        title,
        status: "Not started",
        wordTarget: null,
        document: {
          version: 1,
          blocks: [{ id: ports.id(), kind: "paragraph", runs: [] }],
        },
      },
    ]);
  }
  const restoring = command.kind === "restore";
  const item = book.trash.find((item) => item.chapter.id === command.id);
  const chapter = restoring
    ? item?.chapter
    : chapters.find((chapter) => chapter.id === command.id);
  if (!chapter) throw new Error("This chapter is no longer available.");
  if (command.kind === "update") {
    const title = command.title.trim();
    if (!title) throw new Error("Enter a chapter title.");
    return withOrder(
      book,
      chapters.map((item) =>
        item.id === chapter.id
          ? {
              ...item,
              title,
              status: command.status,
              wordTarget: command.wordTarget,
            }
          : item,
      ),
    );
  }
  if (command.kind === "assign-group") {
    if (
      command.groupId !== null &&
      !book.groups.some((group) => group.id === command.groupId)
    )
      throw new Error("This act is no longer available.");
    return {
      ...book,
      groups: book.groups.map((group) => ({
        ...group,
        chapterIds:
          group.id === command.groupId
            ? [
                ...group.chapterIds.filter((id) => id !== chapter.id),
                chapter.id,
              ]
            : group.chapterIds.filter((id) => id !== chapter.id),
      })),
    };
  }
  if (command.kind === "move") {
    const index = chapters.indexOf(chapter);
    const target = index + (command.direction === "up" ? -1 : 1);
    if (target < 0 || target >= chapters.length) return book;
    chapters.splice(index, 1);
    chapters.splice(target, 0, chapter);
    return withOrder(book, chapters);
  }
  const occurredAt = ports.now();
  const words = countWords(chapter.document);
  const activity = [
    ...book.activity,
    {
      id: ports.id(),
      chapterId: chapter.id,
      chapterTitle: chapter.title,
      occurredAt,
      date: reportingDate(occurredAt, book.reportingTimeZone),
      before: restoring ? 0 : words,
      after: restoring ? words : 0,
      countVersion: 1 as const,
      kind: restoring
        ? ("chapter-restored" as const)
        : ("chapter-removed" as const),
    },
  ];
  if (restoring && item) {
    chapters.splice(Math.min(item.index, chapters.length), 0, chapter);
    return withOrder(
      {
        ...book,
        activity,
        trash: book.trash.filter((entry) => entry !== item),
        groups: book.groups.map((group) =>
          group.id === item.groupId
            ? { ...group, chapterIds: [...group.chapterIds, chapter.id] }
            : group,
        ),
      },
      chapters,
    );
  }
  return withOrder(
    {
      ...book,
      activity,
      trash: [
        ...book.trash,
        {
          chapter,
          index: chapters.indexOf(chapter),
          groupId:
            book.groups.find((group) => group.chapterIds.includes(chapter.id))
              ?.id ?? null,
          removedAt: occurredAt,
        },
      ],
      groups: book.groups.map((group) => ({
        ...group,
        chapterIds: group.chapterIds.filter((id) => id !== chapter.id),
      })),
    },
    chapters.filter((item) => item.id !== chapter.id),
  );
}

export function changeChapters(
  book: WritingBook,
  command: ChapterCommand,
  ports: WritingPorts,
): WritingBook {
  const next = applyChapterCommand(book, command, ports);
  const parsed = savedWritingBookSchema.safeParse({ revision: 0, book: next });
  if (!parsed.success)
    throw new Error(
      "The chapter change is invalid. Use a valid status, positive whole word target and unique identities. Your book is unchanged.",
    );
  return parsed.data.book;
}
