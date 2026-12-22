import { z } from "zod";
import { assetIdSchema } from "../media";
import {
  documentSchema,
  countWords,
  isOmittedPicture,
  omittedPictureSourceSchema,
  type ManuscriptDocument,
} from "../manuscript/content";
import {
  reportingDate,
  orderedChapters,
  picturesDescribed,
  type SavedWritingBook,
} from "./writing-book";
import {
  bookNotesSchema,
  chapterNotesSchema,
  isAttachable,
  passageBookNotesSchema,
} from "../notes";
import { writingGoalSchema } from "./onboarding";
import {
  allCards,
  allMaps,
  emptyIdeaBoard,
  emptyMindMaps,
  ideaBoardIssues,
  ideaBoardSchema,
  mapNodes,
  mindMapIssues,
  mindMapsSchema,
} from "../brainstorming/content";
import { citationIssues, citationSchema } from "../citations/content";

import {
  writingPreferencesSchema,
  defaultWritingPreferences,
} from "./writing-preferences";

const id = z.string().min(1);
const count = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
/** Zones already accepted by Intl; checking a zone constructs a formatter. */
const validTimeZones = new Set<string>();
function validTimeZone(value: string): boolean {
  if (validTimeZones.has(value)) return true;
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
  } catch {
    return false;
  }
  validTimeZones.add(value);
  return true;
}
const instant = z.iso.datetime();
const legacyChapterSchema = z.strictObject({
  id,
  title: z.string(),
  document: documentSchema,
});
const activityFields = {
  id,
  chapterId: id,
  occurredAt: instant,
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  before: count,
  after: count,
  countVersion: z.literal(1),
  kind: z.enum(["writing", "chapter-removed", "chapter-restored"]).optional(),
  chapterTitle: z.string().optional(),
};
const bookFields = {
  countVersion: z.literal(1),
  id,
  title: z.string(),
  createdAt: instant,
  reportingTimeZone: z.string().refine(validTimeZone),
  chapter: legacyChapterSchema,
  activity: z.array(z.strictObject(activityFields)),
};
const legacyBookSchema = z.strictObject({
  ...bookFields,
  schemaVersion: z.literal(1),
});
const notesBookSchema = z.strictObject({
  ...bookFields,
  schemaVersion: z.literal(2),
  notes: chapterNotesSchema,
});
const chapterSchema = legacyChapterSchema.extend({
  status: z
    .enum(["Not started", "Drafting", "Revising", "Complete"])
    .optional(),
  wordTarget: z
    .number()
    .int()
    .positive()
    .max(Number.MAX_SAFE_INTEGER)
    .nullable()
    .optional(),
});
const outlineBookSchema = z.strictObject({
  ...bookFields,
  schemaVersion: z.literal(3),
  notes: chapterNotesSchema,
  author: z.string(),
  remainingChapters: z.array(chapterSchema),
  groups: z.array(
    z.strictObject({ id, title: z.string(), chapterIds: z.array(id).min(1) }),
  ),
  goal: writingGoalSchema.nullable(),
});
const organizationBookSchema = outlineBookSchema.extend({
  schemaVersion: z.literal(4),
  chapter: chapterSchema.nullable(),
  groups: z.array(
    z.strictObject({
      id,
      title: z.string().trim().min(1),
      chapterIds: z.array(id),
    }),
  ),
  trash: z.array(
    z.strictObject({
      chapter: chapterSchema,
      index: count,
      groupId: id.nullable(),
      removedAt: instant,
    }),
  ),
});
const preferencesBookSchema = organizationBookSchema.extend({
  schemaVersion: z.literal(5),
  writingPreferences: writingPreferencesSchema,
});
const passageBookSchema = preferencesBookSchema.extend({
  schemaVersion: z.literal(6),
  notes: passageBookNotesSchema,
});
const pictureBookSchema = preferencesBookSchema.extend({
  schemaVersion: z.literal(7),
  notes: bookNotesSchema,
});
/** Schema 8 adds pictures whose files a book transfer omitted. */
const transferBookSchema = pictureBookSchema.extend({
  schemaVersion: z.literal(8),
});
const goalBookSchema = transferBookSchema.extend({
  schemaVersion: z.literal(9),
  goalBaseline: z.strictObject({ date: z.iso.date(), words: count }).optional(),
});
const boardBookSchema = transferBookSchema.extend({
  schemaVersion: z.literal(9),
  ideaBoard: ideaBoardSchema,
});
/** Schema 10 combines the two independently published schema-9 contracts. */
const currentBookSchema = boardBookSchema.extend({
  schemaVersion: z.literal(10),
  goalBaseline: goalBookSchema.shape.goalBaseline,
});
/** Schema 11 adds named mind maps. */
const mindMapBookSchema = currentBookSchema.extend({
  schemaVersion: z.literal(11),
  mindMaps: mindMapsSchema,
});
/**
 * Schema 12 adds chapter recovery from a restore point, recorded as a
 * labeled current-day adjustment, and permits the explicit permanent removal
 * of expired trash (a chapter whose history ends in its removal).
 */
const recoveryBookSchema = mindMapBookSchema.extend({
  schemaVersion: z.literal(12),
  activity: z.array(
    z.strictObject({
      ...activityFields,
      kind: z
        .enum([
          "writing",
          "chapter-removed",
          "chapter-restored",
          "chapter-recovered",
        ])
        .optional(),
    }),
  ),
});
const coveredBookSchema = recoveryBookSchema.extend({
  schemaVersion: z.literal(13),
  cover: z.union([
    z.strictObject({ assetId: assetIdSchema }),
    z.strictObject({ omitted: omittedPictureSourceSchema }),
  ]),
});
/** Schema 14 adds at least one citation; the cover becomes optional. */
const citedBookSchema = recoveryBookSchema.extend({
  schemaVersion: z.literal(14),
  cover: coveredBookSchema.shape.cover.optional(),
  citations: z.array(citationSchema).min(1),
});
/**
 * Schema 15 labels markers with symbols; numbers need no setting. The cover
 * and citations become optional.
 */
const markedBookSchema = recoveryBookSchema.extend({
  schemaVersion: z.literal(15),
  cover: citedBookSchema.shape.cover,
  citations: citedBookSchema.shape.citations.optional(),
  markerStyle: z.literal("symbols"),
});
interface ChapterDocuments {
  chapter: { document: ManuscriptDocument } | null;
  remainingChapters?: { document: ManuscriptDocument }[];
  trash?: { chapter: { document: ManuscriptDocument } }[];
}
/** Omitted picture sources did not exist before schema 8. */
function hasOmittedPicture(book: ChapterDocuments): boolean {
  const chapters = [
    book.chapter,
    ...(book.remainingChapters ?? []),
    ...(book.trash ?? []).map((item) => item.chapter),
  ];
  return chapters.some((chapter) =>
    chapter?.document.blocks.some(isOmittedPicture),
  );
}
export const savedWritingBookSchema: z.ZodType<SavedWritingBook> = z
  .strictObject({
    revision: count,
    book: z.union([
      legacyBookSchema,
      notesBookSchema,
      outlineBookSchema,
      organizationBookSchema,
      preferencesBookSchema,
      passageBookSchema,
      pictureBookSchema,
      transferBookSchema,
      goalBookSchema,
      boardBookSchema,
      currentBookSchema,
      mindMapBookSchema,
      recoveryBookSchema,
      coveredBookSchema,
      citedBookSchema,
      markedBookSchema,
    ]),
  })
  .refine(
    ({ book }) => book.schemaVersion >= 8 || !hasOmittedPicture(book),
    "Omitted pictures require book schema 8 or later.",
  )
  .transform(({ revision, book }) => ({
    revision,
    book:
      book.schemaVersion === 12 ||
      book.schemaVersion === 13 ||
      book.schemaVersion === 14 ||
      book.schemaVersion === 15
        ? book
        : {
            ...book,
            schemaVersion: 12 as const,
            notes: book.schemaVersion === 1 ? [] : book.notes,
            author: "author" in book ? book.author : "",
            remainingChapters:
              "remainingChapters" in book ? book.remainingChapters : [],
            groups: "groups" in book ? book.groups : [],
            goal: "goal" in book ? book.goal : null,
            trash: "trash" in book ? book.trash : [],
            writingPreferences:
              "writingPreferences" in book
                ? book.writingPreferences
                : { ...defaultWritingPreferences },
            ideaBoard: "ideaBoard" in book ? book.ideaBoard : emptyIdeaBoard(),
            mindMaps: "mindMaps" in book ? book.mindMaps : emptyMindMaps(),
          },
  }))
  .superRefine(({ book }, context) => {
    const issue = (message: string) =>
      context.addIssue({ code: "custom", message });
    if ("goalBaseline" in book && book.goalBaseline && !book.goal)
      issue("A goal baseline requires a writing goal.");
    const live = orderedChapters(book);
    if (!book.chapter && book.remainingChapters.length)
      issue("Invalid empty manuscript.");
    const chapters = [...live, ...book.trash.map((item) => item.chapter)];
    const chapterIds = new Set(chapters.map((chapter) => chapter.id));
    if (chapterIds.size !== chapters.length)
      issue("Duplicate chapter identity.");
    if (book.notes.some((note) => !chapterIds.has(note.chapterId)))
      issue("A note belongs to an unavailable chapter.");
    ideaBoardIssues(book.ideaBoard, chapterIds).forEach(issue);
    mindMapIssues(book.mindMaps, chapterIds).forEach(issue);
    citationIssues(("citations" in book && book.citations) || []).forEach(
      issue,
    );
    const cardIds = new Set(allCards(book.ideaBoard).map((card) => card.id));
    if (
      allMaps(book.mindMaps)
        .flatMap(mapNodes)
        .some((node) => cardIds.has(node.id))
    )
      issue("A mind-map node shares an identity with an idea card.");
    if (
      book.notes.some((note) => {
        const chapter = chapters.find((item) => item.id === note.chapterId);
        return (
          !!chapter &&
          (note.anchor.kind === "range" || note.anchor.kind === "picture") &&
          !isAttachable(chapter.document, note.anchor)
        );
      })
    )
      issue("An attached note does not match its chapter content.");
    if (chapters.some((chapter) => !picturesDescribed(chapter.document)))
      issue("A picture has neither alt text nor a decorative designation.");
    const grouped = book.groups.flatMap((group) => group.chapterIds);
    if (
      new Set(book.groups.map((group) => group.id)).size !==
        book.groups.length ||
      new Set(grouped).size !== grouped.length ||
      grouped.some(
        (chapterId) => !live.some((chapter) => chapter.id === chapterId),
      )
    )
      issue("Invalid chapter groups.");
    if (!validTimeZone(book.reportingTimeZone)) return;
    const removed = new Set<string>();
    const removedCounts = new Map<string, number>();
    const previous = new Map<string, number>();
    const ids = new Set<string>();
    for (const operation of book.activity) {
      if (!instant.safeParse(operation.occurredAt).success) continue;
      if (
        ids.has(operation.id) ||
        operation.before !== (previous.get(operation.chapterId) ?? 0) ||
        operation.date !==
          reportingDate(operation.occurredAt, book.reportingTimeZone)
      )
        issue("Inconsistent writing activity.");
      if (operation.kind === "chapter-removed") {
        if (removed.has(operation.chapterId) || operation.after !== 0)
          issue("Invalid chapter removal.");
        removed.add(operation.chapterId);
        removedCounts.set(operation.chapterId, operation.before);
      } else if (operation.kind === "chapter-restored") {
        if (!removed.has(operation.chapterId) || operation.before !== 0)
          issue("Invalid chapter restoration.");
        removed.delete(operation.chapterId);
      } else if (operation.kind === "chapter-recovered") {
        // Recovery from a restore point may return a chapter whose removal
        // was made permanent; its count then starts again from zero.
        removed.delete(operation.chapterId);
      } else if (removed.has(operation.chapterId))
        issue("Cannot write to trash.");
      ids.add(operation.id);
      previous.set(operation.chapterId, operation.after);
    }
    // A chapter the book no longer keeps must have left through its removal:
    // only expired trash is ever removed permanently.
    for (const chapterId of previous.keys())
      if (!chapterIds.has(chapterId) && !removed.has(chapterId))
        issue("Inconsistent writing activity.");
    if (
      book.trash.some(
        (item) =>
          countWords(item.chapter.document) !==
          removedCounts.get(item.chapter.id),
      )
    )
      issue("Trash content does not match its removal count.");
    if (
      chapters.some(
        (chapter) =>
          (previous.get(chapter.id) ?? 0) !==
            (removed.has(chapter.id) ? 0 : countWords(chapter.document)) ||
          removed.has(chapter.id) !==
            book.trash.some((item) => item.chapter.id === chapter.id),
      )
    )
      issue("Activity does not match manuscript word count.");
  });

export function openWritingBook(raw: unknown) {
  if (raw === null) return { kind: "empty" as const };
  const parsed = savedWritingBookSchema.safeParse(raw);
  if (parsed.success) return { kind: "editable" as const, saved: parsed.data };
  return { kind: "recovery" as const, raw };
}
