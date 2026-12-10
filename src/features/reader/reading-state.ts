import { z } from "zod";

/**
 * Scrolling-reader typography. It is independent of writing preferences
 * (stored in the book) and of print layout, and never changes manuscript text.
 */
export const readingPreferencesSchema = z.strictObject({
  font: z.enum(["serif", "sans", "mono"]),
  /** Text size in CSS pixels at the browser's default text size. */
  size: z.number().min(14).max(32),
  lineHeight: z.number().min(1.2).max(2.4),
  /** Longest line, in ems of the reading text. */
  measure: z.number().min(20).max(48),
  paragraphSpacing: z.number().min(0).max(2),
});
export type ReadingPreferences = z.infer<typeof readingPreferencesSchema>;
export const defaultReadingPreferences: ReadingPreferences = {
  font: "serif",
  size: 20,
  lineHeight: 1.6,
  measure: 36,
  paragraphSpacing: 1,
};

const index = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
/**
 * A semantic place in the manuscript: a chapter and block by identity, a
 * UTF-16 offset into that block's reading text, and the ordinal positions
 * they had when recorded. The ordinals only guide a fallback to the nearest
 * surviving chapter or block once the identified content is gone.
 */
export const readingPositionSchema = z.strictObject({
  chapterId: z.string().min(1),
  chapterIndex: index,
  blockId: z.string().min(1).nullable(),
  blockIndex: index,
  offset: index,
});
export type ReadingPosition = z.infer<typeof readingPositionSchema>;

/** Everything the reader remembers for one book. */
export const readingStateSchema = z.strictObject({
  preferences: readingPreferencesSchema,
  position: readingPositionSchema.nullable(),
  fixed: z
    .strictObject({
      artifactKey: z.string().min(1),
      pageIndex: index,
    })
    .optional(),
});
export type ReadingState = z.infer<typeof readingStateSchema>;
export const defaultReadingState = (): ReadingState => ({
  preferences: { ...defaultReadingPreferences },
  position: null,
});

/**
 * Reading state lives outside the book snapshot, keyed by book ID, so
 * reading never needs editing control or changes the book's revision.
 */
export interface ReadingStore {
  /** The stored, still unvalidated, state for a book; undefined if none. */
  load(bookId: string): Promise<unknown>;
  save(bookId: string, state: ReadingState): Promise<void>;
}

export type OpenedReadingState =
  | { kind: "stored" | "default"; state: ReadingState }
  | { kind: "unreadable"; state: ReadingState };

/** Validate stored reading state; unreadable state falls back to defaults. */
export function openReadingState(raw: unknown): OpenedReadingState {
  if (raw === undefined || raw === null)
    return { kind: "default", state: defaultReadingState() };
  const parsed = readingStateSchema.safeParse(raw);
  return parsed.success
    ? { kind: "stored", state: parsed.data }
    : { kind: "unreadable", state: defaultReadingState() };
}
