import { z } from "zod";
import {
  excerptOf,
  passageContextSchema,
  resolvePassage,
  type ManuscriptDocument,
} from "../manuscript/content";

const id = z.string().min(1);
const position = z.strictObject({
  blockId: id,
  offset: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
});
/** A note attached to text between two stable block positions. */
export const passageAnchorSchema = z.strictObject({
  kind: z.literal("range"),
  from: position,
  to: position,
  excerpt: z.string(),
  context: passageContextSchema,
});
/** A note attached to one picture block, wherever it moves. */
export const pictureAnchorSchema = z.strictObject({
  kind: z.literal("picture"),
  blockId: id,
});
/** The attached content was removed; the last attachment is kept. */
export const detachedAnchorSchema = z.strictObject({
  kind: z.literal("detached"),
  previous: z.discriminatedUnion("kind", [
    passageAnchorSchema,
    pictureAnchorSchema,
  ]),
  reason: z.literal("content-removed"),
});
const chapterAnchorSchema = z.strictObject({ kind: z.literal("chapter") });
const noteFields = { id, chapterId: id, title: z.string(), body: z.string() };
const uniqueNotes = <T extends { id: string }>(notes: T[]) =>
  new Set(notes.map((note) => note.id)).size === notes.length;
export const bookNoteSchema = z.strictObject({
  ...noteFields,
  anchor: z.discriminatedUnion("kind", [
    chapterAnchorSchema,
    passageAnchorSchema,
    pictureAnchorSchema,
    detachedAnchorSchema,
  ]),
});
export const bookNotesSchema = z
  .array(bookNoteSchema)
  .refine(uniqueNotes, "Note identities must be unique.");
/** Book schema 6 notes: passage attachments without pictures. */
export const passageBookNotesSchema = z
  .array(
    z.strictObject({
      ...noteFields,
      anchor: z.discriminatedUnion("kind", [
        chapterAnchorSchema,
        passageAnchorSchema,
        z.strictObject({
          kind: z.literal("detached"),
          previous: passageAnchorSchema,
          reason: z.literal("content-removed"),
        }),
      ]),
    }),
  )
  .refine(uniqueNotes, "Note identities must be unique.");
export type BookNote = z.infer<typeof bookNoteSchema>;
export type PassageAnchor = z.infer<typeof passageAnchorSchema>;
export type PictureAnchor = z.infer<typeof pictureAnchorSchema>;
/** A passage or picture a note can be attached to. */
export type AttachableAnchor = PassageAnchor | PictureAnchor;
const attachableAnchorSchema = z.discriminatedUnion("kind", [
  passageAnchorSchema,
  pictureAnchorSchema,
]);
/** Anchors the editor maps through content changes. */
export type TrackedPassage = {
  id: string;
  anchor: AttachableAnchor | z.infer<typeof detachedAnchorSchema>;
};
const trackedAnchorSchema = z.discriminatedUnion("kind", [
  passageAnchorSchema,
  pictureAnchorSchema,
  detachedAnchorSchema,
]);

/**
 * Whether an anchor identifies existing content: nonempty chapter text, or a
 * picture block (never a placeholder) in this chapter.
 */
export function isAttachable(
  document: ManuscriptDocument,
  anchor: AttachableAnchor,
): boolean {
  if (anchor.kind === "picture")
    return document.blocks.some(
      (block) => block.kind === "picture" && block.id === anchor.blockId,
    );
  return !!resolvePassage(document, anchor.from, anchor.to)?.hasContent;
}

function requireAttachable(
  document: ManuscriptDocument,
  raw: unknown,
): AttachableAnchor {
  const anchor = attachableAnchorSchema.parse(raw);
  if (!isAttachable(document, anchor))
    throw new Error(
      anchor.kind === "picture"
        ? "Select a picture in this chapter to attach this note."
        : "Select chapter text to attach this note.",
    );
  return anchor;
}

export function createPassageNote(
  noteId: string,
  chapterId: string,
  document: ManuscriptDocument,
  rawAnchor: unknown,
): BookNote {
  return bookNoteSchema.parse({
    id: noteId,
    chapterId,
    title: "",
    body: "",
    anchor: requireAttachable(document, rawAnchor),
  });
}

/** Explicitly attach a note to a newly selected passage or picture. */
export function reattachNote(
  note: BookNote,
  document: ManuscriptDocument,
  rawAnchor: unknown,
): BookNote {
  if (note.anchor.kind === "chapter")
    throw new Error("Chapter notes are not attached to a passage or picture.");
  return { ...note, anchor: requireAttachable(document, rawAnchor) };
}

/**
 * Keep an attachment only while it still identifies the same text or picture.
 * Edits made without editor mapping never move a note to a guessed location.
 */
export function reconcileAnchor(
  note: BookNote,
  document: ManuscriptDocument,
): BookNote {
  const anchor = note.anchor;
  if (anchor.kind === "chapter" || anchor.kind === "detached") return note;
  if (anchor.kind === "picture") {
    if (isAttachable(document, anchor)) return note;
  } else {
    const passage = resolvePassage(document, anchor.from, anchor.to);
    if (passage?.hasContent && excerptOf(passage.text) === anchor.excerpt)
      return note;
  }
  return {
    ...note,
    anchor: { kind: "detached", previous: anchor, reason: "content-removed" },
  };
}

export function trackedPassages(
  notes: BookNote[],
  chapterId: string,
): TrackedPassage[] {
  return notes.flatMap((note) =>
    note.chapterId === chapterId && note.anchor.kind !== "chapter"
      ? [{ id: note.id, anchor: note.anchor }]
      : [],
  );
}

/**
 * Apply anchors mapped by the editor alongside a changed chapter document.
 * Notes without a mapped anchor are reconciled against the new text.
 */
export function applyPassageAnchors(
  notes: BookNote[],
  chapterId: string,
  document: ManuscriptDocument,
  tracked: readonly { id: string; anchor: unknown }[] = [],
): BookNote[] {
  return notes.map((note) => {
    if (note.chapterId !== chapterId || note.anchor.kind === "chapter")
      return note;
    const mapped = tracked.find((item) => item.id === note.id);
    if (!mapped) return reconcileAnchor(note, document);
    const anchor = trackedAnchorSchema.parse(mapped.anchor);
    if (anchor.kind !== "detached" && !isAttachable(document, anchor))
      throw new Error("A mapped attachment does not match the chapter.");
    return { ...note, anchor };
  });
}
