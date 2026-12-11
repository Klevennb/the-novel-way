import { describe, expect, test } from "vitest";
import {
  TRASH_RETENTION_DAYS,
  allChapters,
  expiredTrash,
  openWritingBook,
  purgeTrash,
  trashItems,
  validateWritingTransition,
  type WritingBook,
} from "../../src/features/book";
import {
  allCards,
  allMaps,
  mapNodes,
} from "../../src/features/brainstorming/content";
import { NOW, ideaBoard, mindMaps, richBook } from "./transfer-fixtures";

const DAY = 24 * 60 * 60 * 1000;
const later = (days: number) =>
  new Date(Date.parse(NOW) + days * DAY).toISOString();

/** A book with a trashed chapter, board trash and map trash, all removed at NOW. */
function book(): WritingBook {
  const saved = richBook("asset-live", "asset-cut");
  const [first] = allChapters(saved.book);
  const cut = saved.book.trash[0]?.chapter;
  if (!first || !cut) throw new Error("Fixture chapters missing");
  return {
    ...saved.book,
    ideaBoard: ideaBoard(first.id, cut.id),
    mindMaps: mindMaps(first.id, cut.id),
  };
}
const CUT_ID = book().trash[0]?.chapter.id ?? "missing";
const keys = (items: { key: string }[]) => items.map((item) => item.key).sort();

describe("trash retention", () => {
  test("lists every top-level trash entry with its eligibility date", () => {
    const items = trashItems(book());
    expect(keys(items)).toEqual(
      [
        "branch:node-cut",
        "card:card-storm",
        `chapter:${CUT_ID}`,
        "connection:link-old",
        "connection:link-storm",
        "map:map-old",
      ].sort(),
    );
    for (const item of items)
      expect(item.eligibleAt).toBe(later(TRASH_RETENTION_DAYS));
  });

  test("nothing is eligible before thirty days have passed", () => {
    expect(expiredTrash(book(), later(TRASH_RETENTION_DAYS))).toHaveLength(6);
    expect(expiredTrash(book(), later(TRASH_RETENTION_DAYS - 0.0001))).toEqual(
      [],
    );
  });

  test("a card waits for connections removed with it", () => {
    const current = book();
    const link = current.ideaBoard.connectionTrash[1];
    if (!link) throw new Error("Fixture connection missing");
    current.ideaBoard.connectionTrash[1] = { ...link, removedAt: later(5) };
    const eligible = keys(expiredTrash(current, later(TRASH_RETENTION_DAYS)));
    expect(eligible).not.toContain("card:card-storm");
    expect(eligible).not.toContain("connection:link-storm");
    expect(eligible).toContain("connection:link-old");
  });

  test("permanent removal drops notes and links to removed chapters but keeps history", () => {
    const current = book();
    const eligible = expiredTrash(current, later(TRASH_RETENTION_DAYS));
    const next = purgeTrash(current, new Set(keys(eligible)));
    expect(next.trash).toEqual([]);
    expect(next.notes.some((note) => note.chapterId === CUT_ID)).toBe(false);
    expect(next.notes.length).toBeGreaterThan(0);
    expect(next.activity).toEqual(current.activity);
    expect(next.ideaBoard.cardTrash).toEqual([]);
    expect(next.ideaBoard.connectionTrash).toEqual([]);
    expect(next.ideaBoard.cards).toHaveLength(2);
    expect(next.mindMaps.mapTrash).toEqual([]);
    expect(next.mindMaps.maps[0]?.nodeTrash).toEqual([]);
    const links = [
      ...allCards(next.ideaBoard).flatMap((card) => card.chapterIds),
      ...allMaps(next.mindMaps)
        .flatMap(mapNodes)
        .flatMap((node) => node.chapterIds),
    ];
    expect(links).not.toContain(CUT_ID);
    expect(links).toContain(allChapters(next)[0]?.id);
    expect(openWritingBook({ revision: 1, book: next }).kind).toBe("editable");
    expect(() =>
      validateWritingTransition(current, next, later(TRASH_RETENTION_DAYS)),
    ).not.toThrow();
  });

  test("storage refuses early, unclocked or impure permanent removal", () => {
    const current = book();
    const all = new Set(keys(trashItems(current)));
    const next = purgeTrash(current, all);
    expect(() =>
      validateWritingTransition(current, next, later(TRASH_RETENTION_DAYS - 1)),
    ).toThrow(/at least 30 days/);
    expect(() => validateWritingTransition(current, next)).toThrow(
      /recoverable trash/,
    );
    const renamed = { ...next, title: "Also renamed" };
    expect(() =>
      validateWritingTransition(current, renamed, later(TRASH_RETENTION_DAYS)),
    ).toThrow(/change nothing else/);
    // Leaving a connection to a removed card behind would not validate.
    const partial = purgeTrash(current, new Set(["card:card-storm"]));
    expect(openWritingBook({ revision: 1, book: partial }).kind).toBe(
      "recovery",
    );
  });

  test("a branch waits for an earlier branch removed from inside it", () => {
    const current = book();
    const map = current.mindMaps.maps[0];
    if (!map) throw new Error("Fixture map missing");
    // Remove the cut branch's child first, then the cut branch later.
    const [root, child] = map.nodeTrash[0]?.nodes ?? [];
    if (!root || !child) throw new Error("Fixture branch missing");
    map.nodeTrash = [
      { nodes: [child], index: 0, removedAt: NOW },
      { nodes: [root], index: 1, removedAt: later(10) },
    ];
    expect(openWritingBook({ revision: 1, book: current }).kind).toBe(
      "editable",
    );
    const early = keys(expiredTrash(current, later(TRASH_RETENTION_DAYS)));
    expect(early).toContain("branch:node-cut-child");
    expect(early).not.toContain("branch:node-cut");
    const both = keys(expiredTrash(current, later(TRASH_RETENTION_DAYS + 10)));
    expect(both).toEqual(
      expect.arrayContaining(["branch:node-cut", "branch:node-cut-child"]),
    );
    const purged = purgeTrash(current, new Set(both));
    expect(purged.mindMaps.maps[0]?.nodeTrash).toEqual([]);
    expect(openWritingBook({ revision: 1, book: purged }).kind).toBe(
      "editable",
    );
  });
});
