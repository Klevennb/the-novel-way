import { z } from "zod";

/**
 * Where the author was in a book: the open chapter, how far the page was
 * scrolled, and the cursor in each chapter they visited. It is browser UI
 * state, kept per device; it is never part of the book or its backups.
 */
export interface WritingPlace {
  chapterId: string;
  scrollY: number;
  cursors: Record<string, Cursor>;
}
export interface Cursor {
  anchor: number;
  head: number;
}

/** Cursors kept per book; the least recently visited chapters go first. */
export const MAX_REMEMBERED_CURSORS = 50;

const position = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
const placeSchema = z.object({
  chapterId: z.string().min(1).max(200),
  scrollY: z.number().finite().min(0),
  cursors: z.record(
    z.string().min(1).max(200),
    z.object({ anchor: position, head: position }),
  ),
});

/** A stored place, or undefined when it is missing or not understood. */
export function parseWritingPlace(raw: unknown): WritingPlace | undefined {
  const parsed = placeSchema.safeParse(raw);
  return parsed.success ? parsed.data : undefined;
}

/**
 * The place after visiting `chapterId` with `cursor`. Chapters no longer in
 * the book are forgotten, and only the most recent cursors are kept.
 */
export function rememberPlace(
  previous: WritingPlace | undefined,
  visit: { chapterId: string; scrollY: number; cursor: Cursor },
  chapterIds: readonly string[],
): WritingPlace {
  const present = new Set(chapterIds);
  const others = Object.entries(previous?.cursors ?? {}).filter(
    ([id]) => present.has(id) && id !== visit.chapterId,
  );
  const kept = others.slice(-(MAX_REMEMBERED_CURSORS - 1));
  return {
    chapterId: visit.chapterId,
    scrollY: Math.max(0, visit.scrollY),
    cursors: Object.fromEntries([...kept, [visit.chapterId, visit.cursor]]),
  };
}

/** Per-device storage for places, keyed by book identity. */
export interface WritingPlaces {
  load(bookId: string): unknown;
  save(bookId: string, place: WritingPlace): void;
}
/** For hosts without such storage: nothing is remembered. */
export const forgetfulPlaces: WritingPlaces = {
  load: () => undefined,
  save: () => {},
};
