import { countWords } from "../manuscript/content";
import { orderedChapters, type WritingBook } from "./writing-book";
import {
  validateIdeaBoardTransition,
  validateMindMapsTransition,
} from "../brainstorming/content";

const equal = (left: unknown, right: unknown) =>
  JSON.stringify(left) === JSON.stringify(right);

/** Check preservation against the committed snapshot inside the fenced transaction. */
export function validateWritingTransition(
  current: WritingBook,
  next: WritingBook,
): void {
  if (
    next.id !== current.id ||
    next.createdAt !== current.createdAt ||
    next.reportingTimeZone !== current.reportingTimeZone
  )
    throw new Error(
      "Book identity and reporting timezone cannot change during writing.",
    );
  const addedActivity = next.activity.slice(current.activity.length);
  if (
    !equal(next.activity.slice(0, current.activity.length), current.activity) ||
    addedActivity.length > 1
  )
    throw new Error("Writing activity must preserve the committed history.");
  validateIdeaBoardTransition(current.ideaBoard, next.ideaBoard);
  validateMindMapsTransition(current.mindMaps, next.mindMaps);
  const before = orderedChapters(current);
  const after = orderedChapters(next);
  const allBefore = [...before, ...current.trash.map((item) => item.chapter)];
  const allAfter = [...after, ...next.trash.map((item) => item.chapter)];
  const changedDocuments: string[] = [];
  const removed = before.filter(
    (chapter) => !after.some((item) => item.id === chapter.id),
  );
  const restored = current.trash.filter((item) =>
    after.some((chapter) => chapter.id === item.chapter.id),
  );
  if (removed.length + restored.length > 1)
    throw new Error("Change one chapter at a time.");
  for (const chapter of allBefore) {
    const replacement = allAfter.find((item) => item.id === chapter.id);
    if (!replacement)
      throw new Error("Chapters must be preserved in recoverable trash.");
    const wasTrashed = current.trash.find(
      (item) => item.chapter.id === chapter.id,
    );
    const nowTrashed = next.trash.find(
      (item) => item.chapter.id === chapter.id,
    );
    if (wasTrashed || nowTrashed) {
      if (!equal(chapter, replacement))
        throw new Error("Trash recovery must preserve the original chapter.");
      const notes = (book: WritingBook) =>
        book.notes.filter((note) => note.chapterId === chapter.id);
      if (!equal(notes(current), notes(next)))
        throw new Error("Trash must preserve chapter notes.");
      if (wasTrashed && nowTrashed && !equal(wasTrashed, nowTrashed))
        throw new Error("Trash ordering context cannot change.");
    } else if (!equal(chapter.document, replacement.document))
      changedDocuments.push(chapter.id);
  }
  for (const chapter of allAfter.filter(
    (chapter) => !allBefore.some((item) => item.id === chapter.id),
  )) {
    if (
      !after.some((item) => item.id === chapter.id) ||
      countWords(chapter.document) !== 0 ||
      chapter.document.blocks.some(
        (block) => block.kind !== "paragraph" || block.runs.length,
      )
    )
      throw new Error("New chapters must start empty.");
  }
  const operation = addedActivity[0];
  const structural = removed[0] ?? restored[0]?.chapter;
  if (structural) {
    const kind = removed.length ? "chapter-removed" : "chapter-restored";
    if (
      changedDocuments.length ||
      operation?.kind !== kind ||
      operation.chapterId !== structural.id ||
      operation.chapterTitle !== structural.title
    )
      throw new Error(
        "Chapter removal and restoration require labeled structural activity.",
      );
    if (removed.length) {
      const entry = next.trash.find(
        (item) => item.chapter.id === structural.id,
      );
      const groupId =
        current.groups.find((group) => group.chapterIds.includes(structural.id))
          ?.id ?? null;
      if (
        !entry ||
        entry.index !== before.indexOf(structural) ||
        entry.groupId !== groupId ||
        entry.removedAt !== operation.occurredAt
      )
        throw new Error("Trash must retain the chapter's ordering context.");
    }
  } else if (operation) {
    if (
      (operation.kind ?? "writing") !== "writing" ||
      !after.some((chapter) => chapter.id === operation.chapterId) ||
      changedDocuments.some((id) => id !== operation.chapterId)
    )
      throw new Error("Activity must describe the changed chapter.");
  } else if (changedDocuments.length)
    throw new Error("Writing changes require activity.");
}
