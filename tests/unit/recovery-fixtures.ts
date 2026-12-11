import {
  createWritingBook,
  savedWritingBookSchema,
  validateWritingTransition,
  WritingSession,
  type SavedWritingBook,
  type WritingBook,
} from "../../src/features/book";

export const RECOVERY_START = "2026-12-01T12:00:00.000Z";
const DAY = 24 * 60 * 60 * 1000;
const START = Date.parse(RECOVERY_START);

/** A session over an in-memory repository that applies the same checks as storage. */
export function recoveryHarness() {
  let sequence = 0;
  let clock = START;
  const ports = {
    id: () => `id-${++sequence}`,
    now: () => new Date(clock).toISOString(),
  };
  let saved: SavedWritingBook = {
    revision: 0,
    book: createWritingBook("UTC", ports),
  };
  const repository = {
    load: async () => structuredClone(saved),
    create: async () => saved,
    save: async (revision: number, book: WritingBook) => {
      const incoming = savedWritingBookSchema.parse({
        revision: revision + 1,
        book,
      });
      validateWritingTransition(saved.book, incoming.book, ports.now());
      return (saved = structuredClone(incoming));
    },
  };
  const session = new WritingSession(saved, repository, ports);
  return {
    session,
    ports,
    saved: () => saved,
    advance: (days: number) => {
      clock += days * DAY;
    },
  };
}

/**
 * A saved book whose history holds a permanently removed chapter, a
 * chapter recovered from a restore point, and the points themselves.
 */
export async function retainedHistory() {
  const { session, saved, advance } = recoveryHarness();
  const chapterId = session.activeChapter.id;
  session.edit("First draft words");
  session.changeChapters({ kind: "create", title: "Doomed" });
  await session.flush();
  const automatic = structuredClone(saved());
  const doomed = saved().book.remainingChapters[0]?.id ?? "missing";
  session.changeChapters({ kind: "remove", id: doomed });
  session.edit("Rewritten");
  await session.flush();
  advance(31);
  session.purgeExpiredTrash();
  await session.flush();
  const pinned = structuredClone(saved());
  session.recoverChapter(automatic.book, chapterId);
  await session.flush();
  return {
    active: saved(),
    recovery: [
      {
        id: "11111111-1111-4111-8111-111111111111",
        createdAt: RECOVERY_START,
        saved: automatic,
        reason: "automatic" as const,
      },
      {
        id: "22222222-2222-4222-8222-222222222222",
        createdAt: new Date(START + 31 * DAY).toISOString(),
        saved: pinned,
        reason: "pre-chapter-recovery" as const,
      },
    ],
  };
}
