import { describe, expect, test } from "vitest";
import {
  openWritingBook,
  orderedChapters,
  recoverChapter,
  validateWritingTransition,
} from "../../src/features/book";
import {
  excerptOf,
  resolvePassage,
  type ManuscriptDocument,
} from "../../src/features/manuscript/content";
import { growthLabel, progressSummary } from "../../src/features/progress";
import { RECOVERY_START, recoveryHarness } from "./recovery-fixtures";

const DAY = 24 * 60 * 60 * 1000;
const START = Date.parse(RECOVERY_START);

const withText = (blockId: string, text: string): ManuscriptDocument => ({
  version: 1,
  blocks: [{ id: blockId, kind: "paragraph", runs: [{ text, marks: [] }] }],
});
function range(
  document: ManuscriptDocument,
  blockId: string,
  from: number,
  to: number,
) {
  const passage = resolvePassage(
    document,
    { blockId, offset: from },
    { blockId, offset: to },
  );
  if (!passage) throw new Error("Unresolvable fixture passage");
  return {
    kind: "range" as const,
    from: { blockId, offset: from },
    to: { blockId, offset: to },
    excerpt: excerptOf(passage.text),
    context: passage.context,
  };
}
function must<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error("Missing fixture");
  return value;
}

describe("recovering a chapter from a restore point", () => {
  test("restores text, details and notes in place, keeping later notes", async () => {
    const { session, saved, advance } = recoveryHarness();
    const chapterId = session.activeChapter.id;
    const blockId = must(session.activeChapter.document.blocks[0]).id;
    session.editDocument(withText(blockId, "The brave old harbour"));
    const kept = must(
      session.addPassageNote(
        range(session.activeChapter.document, blockId, 4, 9),
      ),
    );
    session.editNote(kept, "Brave", "Earlier reasoning");
    await session.flush();
    const point = structuredClone(saved().book);

    advance(1);
    session.editNote(kept, "Brave", "Rewritten reasoning");
    session.editDocument(withText(blockId, "A new opening line entirely"));
    const later = must(
      session.addPassageNote(
        range(session.activeChapter.document, blockId, 2, 5),
      ),
    );
    session.changeChapters({
      kind: "update",
      id: chapterId,
      title: "Renamed",
      status: "Revising",
      wordTarget: 900,
    });
    await session.flush();

    session.recoverChapter(point, chapterId);
    await session.flush();
    const book = saved().book;
    const chapter = must(orderedChapters(book)[0]);
    expect(chapter).toEqual(must(orderedChapters(point)[0]));
    expect(book.notes.find((note) => note.id === kept)).toEqual(
      point.notes.find((note) => note.id === kept),
    );
    // A note written after the point stays, detached from text that is gone.
    expect(book.notes.find((note) => note.id === later)).toMatchObject({
      anchor: { kind: "detached", reason: "content-removed" },
    });
    expect(book.activity.at(-1)).toMatchObject({
      kind: "chapter-recovered",
      chapterId,
      chapterTitle: "Chapter 1",
      before: 5,
      after: 4,
      date: "2026-12-02",
    });
    // Earlier activity is untouched: recovery is a labeled adjustment today.
    expect(book.activity.slice(0, point.activity.length)).toEqual(
      point.activity,
    );
    const summary = progressSummary(book, new Date(START + DAY).toISOString());
    expect(summary.daily.at(-1)).toMatchObject({
      date: "2026-12-02",
      adjustments: -1,
    });
    expect(growthLabel("chapter-recovered")).toMatch(/recovery adjustment/);
  });

  test("returns a chapter whose removal was made permanent to its place and act", async () => {
    const { session, saved, advance } = recoveryHarness();
    session.changeChapters({ kind: "create", title: "Second" });
    session.changeChapters({ kind: "create", title: "Third" });
    session.changeChapters({ kind: "create-group", title: "Act One" });
    await session.flush();
    const [, second] = orderedChapters(saved().book);
    const groupId = must(saved().book.groups[0]).id;
    session.changeChapters({
      kind: "assign-group",
      id: must(second).id,
      groupId,
    });
    session.selectChapter(must(second).id);
    session.edit("Words worth keeping here");
    const note = must(session.addNote());
    await session.flush();
    const point = structuredClone(saved().book);

    session.changeChapters({ kind: "remove", id: must(second).id });
    await session.flush();
    advance(31);
    expect(session.purgeExpiredTrash()).toBe(1);
    await session.flush();
    expect(saved().book.notes).toEqual([]);
    expect(openWritingBook(saved()).kind).toBe("editable");

    session.recoverChapter(point, must(second).id);
    await session.flush();
    const book = saved().book;
    expect(orderedChapters(book).map((chapter) => chapter.title)).toEqual([
      "Chapter 1",
      "Second",
      "Third",
    ]);
    expect(must(book.groups[0]).chapterIds).toEqual([must(second).id]);
    expect(book.notes.map((item) => item.id)).toEqual([note]);
    expect(book.activity.at(-1)).toMatchObject({
      kind: "chapter-recovered",
      before: 0,
      after: 4,
    });
    expect(openWritingBook(saved()).kind).toBe("editable");
  });

  test("refuses chapters in the trash, unchanged chapters and unknown chapters", async () => {
    const { session, saved, ports } = recoveryHarness();
    const chapterId = session.activeChapter.id;
    session.edit("Some words");
    await session.flush();
    const point = structuredClone(saved().book);
    const book = saved().book;
    expect(() => recoverChapter(book, point, chapterId, ports)).toThrow(
      /already matches/,
    );
    expect(() => recoverChapter(book, point, "missing", ports)).toThrow(
      /does not contain/,
    );
    session.changeChapters({ kind: "remove", id: chapterId });
    await session.flush();
    expect(() => session.recoverChapter(point, chapterId)).toThrow(
      /in the trash/,
    );
    expect(saved().book.trash).toHaveLength(1);
  });

  test("storage refuses a recovery whose adjustment does not match the change", async () => {
    const { session, saved, ports } = recoveryHarness();
    const chapterId = session.activeChapter.id;
    session.edit("One two three");
    await session.flush();
    const point = structuredClone(saved().book);
    session.edit("One");
    await session.flush();
    const current = saved().book;
    const recovered = recoverChapter(current, point, chapterId, ports);
    const operation = must(recovered.activity.at(-1));
    const mislabeled = {
      ...recovered,
      activity: [
        ...recovered.activity.slice(0, -1),
        { ...operation, before: 3 },
      ],
    };
    expect(() =>
      validateWritingTransition(current, mislabeled, ports.now()),
    ).toThrow();
    const otherChapter = {
      ...recovered,
      activity: [
        ...recovered.activity.slice(0, -1),
        { ...operation, chapterId: "elsewhere" },
      ],
    };
    expect(() =>
      validateWritingTransition(current, otherChapter, ports.now()),
    ).toThrow(/labeled adjustment/);
    expect(() =>
      validateWritingTransition(current, recovered, ports.now()),
    ).not.toThrow();
  });

  test("schema 11 books cannot hold recovery activity", async () => {
    const { session, saved, ports } = recoveryHarness();
    session.edit("One two three");
    await session.flush();
    const point = structuredClone(saved().book);
    session.edit("One");
    await session.flush();
    const recovered = recoverChapter(
      saved().book,
      point,
      session.activeChapter.id,
      ports,
    );
    expect(
      openWritingBook({
        revision: 1,
        book: { ...recovered, schemaVersion: 11 },
      }).kind,
    ).toBe("recovery");
  });
});
