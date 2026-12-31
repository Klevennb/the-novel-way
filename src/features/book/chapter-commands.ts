import { savedWritingBookSchema } from "./writing-validation";
import { actOf, withAct } from "./chapter-acts";
import { countWords } from "../manuscript/content";
import {
  orderedChapters,
  reportingDate,
  type WritingBook,
  type WritingPorts,
  type WritingChapter,
} from "./writing-book";

export type ChapterCommand =
  /** A new chapter goes after `after`, in its act, or else at the end. */
  | { kind: "create"; title: string; after?: string }
  | { kind: "remove" | "restore"; id: string }
  | { kind: "create-group"; title: string }
  | { kind: "assign-group"; id: string; groupId: string | null }
  | { kind: "move"; id: string; direction: "up" | "down" }
  /** Dropped on another chapter: take its place and its act. */
  | { kind: "move-to"; id: string; targetId: string }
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

function createChapter(
  book: WritingBook,
  command: Extract<ChapterCommand, { kind: "create" }>,
  ports: WritingPorts,
): WritingBook {
  const title = command.title.trim();
  if (!title) throw new Error("Enter a chapter title.");
  const chapters = orderedChapters(book);
  const created: WritingChapter = {
    id: ports.id(),
    title,
    status: "Not started",
    wordTarget: null,
    document: {
      version: 1,
      blocks: [{ id: ports.id(), kind: "paragraph", runs: [] }],
    },
  };
  const after = chapters.findIndex((item) => item.id === command.after);
  if (after === -1 || !command.after)
    return withOrder(book, [...chapters, created]);
  chapters.splice(after + 1, 0, created);
  return withAct(
    withOrder(book, chapters),
    created.id,
    actOf(book, command.after),
  );
}

/**
 * One step up or down. Where the neighbour is in another act, or in none,
 * the step crosses that boundary: the chapter joins the neighbour's act and
 * keeps its place, so every act stays one unbroken run of chapters.
 */
function moveChapter(
  book: WritingBook,
  chapter: WritingChapter,
  command: Extract<ChapterCommand, { kind: "move" }>,
): WritingBook {
  const chapters = orderedChapters(book);
  const index = chapters.findIndex((item) => item.id === chapter.id);
  const target = index + (command.direction === "up" ? -1 : 1);
  const neighbour = chapters[target];
  if (!neighbour) return book;
  const act = actOf(book, neighbour.id);
  if (act !== actOf(book, chapter.id)) return withAct(book, chapter.id, act);
  chapters.splice(index, 1);
  chapters.splice(target, 0, chapter);
  return withOrder(book, chapters);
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
  if (command.kind === "create") return createChapter(book, command, ports);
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
    return withAct(book, chapter.id, command.groupId);
  }
  if (command.kind === "move") return moveChapter(book, chapter, command);
  if (command.kind === "move-to") {
    const to = chapters.findIndex((item) => item.id === command.targetId);
    if (to === -1) throw new Error("This chapter is no longer available.");
    if (command.targetId === chapter.id) return book;
    chapters.splice(chapters.indexOf(chapter), 1);
    chapters.splice(to, 0, chapter);
    return withAct(
      withOrder(book, chapters),
      chapter.id,
      actOf(book, command.targetId),
    );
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
