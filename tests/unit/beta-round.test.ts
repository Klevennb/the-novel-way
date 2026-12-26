import { describe, expect, test } from "vitest";
import {
  chapterRange,
  NO_CHAPTERS,
  prepareRound,
  resolveSelection,
  ROUND_NAME_MAX_LENGTH,
  roundNameProblem,
  roundSource,
  roundSummary,
  selectRound,
  WHOLE_MANUSCRIPT,
  withChapters,
  withoutChapter,
  type RoundSelection,
} from "../../src/features/beta-reading";
import {
  createWritingBook,
  withCitations,
  type WritingBook,
  type WritingChapter,
} from "../../src/features/book";
import type { Citation } from "../../src/features/citations/content";
import { ideaBoard, mindMaps, NOW } from "./transfer-fixtures";

const SHARED = "0f1e2d3c-4b5a-4968-8776-00000000000a";
const ONLY_A = "0f1e2d3c-4b5a-4968-8776-00000000000b";
const ONLY_C = "0f1e2d3c-4b5a-4968-8776-00000000000c";
const TRASHED = "0f1e2d3c-4b5a-4968-8776-00000000000d";

const text = (value: string) => ({ text: value, marks: [] });
const picture = (id: string, assetId: string, caption: string) => ({
  id,
  kind: "picture" as const,
  assetId,
  caption,
  alt: `Alt ${caption}`,
  decorative: false,
  width: "medium" as const,
});
const source = (id: string, title: string): Citation => ({
  id,
  kind: "book",
  title,
  creators: "R. Keeper",
  publication: "Harbour Press",
  published: "1931",
  url: "",
  details: "",
});
const chapter = (
  id: string,
  title: string,
  blocks: WritingChapter["document"]["blocks"],
): WritingChapter => ({
  id,
  title,
  status: "Drafting",
  wordTarget: 4000,
  document: { version: 3, blocks },
});

/**
 * Three live chapters share and separate pictures; the middle one has a
 * footnote, a citation reference and editor-only material. A trashed
 * chapter, notes, uncited sources, brainstorming and goals surround them.
 */
function fixture(): WritingBook {
  let sequence = 0;
  const base = createWritingBook("UTC", {
    id: () => `id-${++sequence}`,
    now: () => NOW,
  });
  const a = chapter("ch-a", "Arrival", [
    { id: "a1", kind: "paragraph", runs: [text("Fog over the harbour")] },
    picture("a-shared", SHARED, "Shared quay"),
    picture("a-only", ONLY_A, "Only in Arrival"),
  ]);
  const b = chapter("ch-b", "", [
    {
      id: "b1",
      kind: "paragraph",
      runs: [
        text("The keeper wrote"),
        { kind: "footnote", id: "fn", body: "Log entry kept" },
        text(" daily"),
        { kind: "citation", id: "ref", citationId: "cited" },
      ],
    },
    picture("b-shared", SHARED, "Shared quay again"),
    { id: "b-ph", kind: "picture-placeholder", description: "SECRET map" },
    { id: "b2", kind: "scene-break" },
  ]);
  const c = chapter("ch-c", "Storm", [
    { id: "c1", kind: "heading", level: 2, runs: [text("Gale")] },
    picture("c-only", ONLY_C, "Only in Storm"),
  ]);
  const cut = chapter("ch-cut", "Cut scene", [
    { id: "x1", kind: "paragraph", runs: [text("TRASHED words")] },
    picture("x-pic", TRASHED, "Trashed picture"),
  ]);
  const book: WritingBook = {
    ...base,
    title: "The Lighthouse",
    author: "A. Writer",
    chapter: a,
    remainingChapters: [b, c],
    trash: [{ chapter: cut, index: 3, groupId: null, removedAt: NOW }],
    groups: [{ id: "act", title: "SECRET act", chapterIds: ["ch-a"] }],
    goal: { target: 50000, start: "2026-11-01", end: "2026-11-30" },
    notes: [
      {
        id: "note",
        chapterId: "ch-b",
        title: "SECRET title",
        body: "SECRET chapter note",
        anchor: { kind: "chapter" },
      },
      {
        id: "pic-note",
        chapterId: "ch-a",
        title: "",
        body: "SECRET picture note",
        anchor: { kind: "picture", blockId: "a-shared" },
      },
    ],
    ideaBoard: ideaBoard("ch-a", "ch-cut"),
    mindMaps: mindMaps("ch-a", "ch-cut"),
  };
  return withCitations(book, [
    source("cited", "Tide tables"),
    source("unused", "SECRET uncited atlas"),
  ]);
}

const ORDER = ["ch-a", "ch-b", "ch-c"];

describe("round chapter selection", () => {
  test("a whole-manuscript round follows the book, including inserted chapters", () => {
    expect(resolveSelection(WHOLE_MANUSCRIPT, ORDER)).toEqual({
      chapterIds: ORDER,
      absent: 0,
    });
    expect(
      resolveSelection(WHOLE_MANUSCRIPT, ["ch-a", "new", "ch-b", "ch-c"])
        .chapterIds,
    ).toEqual(["ch-a", "new", "ch-b", "ch-c"]);
  });

  test("explicit choices keep chapter identity through insertion and reordering", () => {
    const chosen = withChapters(NO_CHAPTERS, ["ch-c", "ch-a"]);
    expect(resolveSelection(chosen, ORDER).chapterIds).toEqual([
      "ch-a",
      "ch-c",
    ]);
    // A chapter inserted between two chosen ones is not added.
    expect(
      resolveSelection(chosen, ["ch-a", "new", "ch-b", "ch-c"]).chapterIds,
    ).toEqual(["ch-a", "ch-c"]);
    // Reordering follows the manuscript, not the order of choosing.
    expect(resolveSelection(chosen, ["ch-c", "ch-b", "ch-a"])).toEqual({
      chapterIds: ["ch-c", "ch-a"],
      absent: 0,
    });
  });

  test("removed chapters drop out, are counted, and return when restored", () => {
    const chosen = withChapters(NO_CHAPTERS, ["ch-a", "ch-b"]);
    expect(resolveSelection(chosen, ["ch-a", "ch-c"])).toEqual({
      chapterIds: ["ch-a"],
      absent: 1,
    });
    expect(resolveSelection(chosen, ORDER).chapterIds).toEqual([
      "ch-a",
      "ch-b",
    ]);
  });

  test("ranges and single chapters combine without duplicates", () => {
    expect(chapterRange(ORDER, "ch-a", "ch-b")).toEqual(["ch-a", "ch-b"]);
    expect(chapterRange(ORDER, "ch-c", "ch-b")).toEqual(["ch-b", "ch-c"]);
    expect(chapterRange(ORDER, "ch-b", "ch-b")).toEqual(["ch-b"]);
    expect(chapterRange(ORDER, "ch-a", "missing")).toEqual([]);
    let selection: RoundSelection = withChapters(NO_CHAPTERS, ["ch-b"]);
    selection = withChapters(selection, chapterRange(ORDER, "ch-a", "ch-b"));
    selection = withChapters(selection, ["ch-c", "ch-b"]);
    expect(selection).toEqual({
      kind: "chapters",
      chapterIds: ["ch-b", "ch-a", "ch-c"],
    });
    expect(resolveSelection(selection, ORDER).chapterIds).toEqual(ORDER);
    expect(withoutChapter(selection, "ch-a")).toEqual({
      kind: "chapters",
      chapterIds: ["ch-b", "ch-c"],
    });
  });

  test("choosing from a whole-manuscript round starts an explicit choice", () => {
    expect(withChapters(WHOLE_MANUSCRIPT, ["ch-b"])).toEqual({
      kind: "chapters",
      chapterIds: ["ch-b"],
    });
    expect(withoutChapter(WHOLE_MANUSCRIPT, "ch-b")).toEqual(NO_CHAPTERS);
    expect(resolveSelection(NO_CHAPTERS, ORDER)).toEqual({
      chapterIds: [],
      absent: 0,
    });
  });
});

describe("prepared round copy", () => {
  test("contains only the selected chapters' reader-facing content", () => {
    const round = prepareRound(fixture(), {
      name: "  First readers ",
      selection: withChapters(NO_CHAPTERS, ["ch-b"]),
    });
    expect(round.name).toBe("First readers");
    expect(round.title).toBe("The Lighthouse");
    expect(round.chapters.map((item) => [item.id, item.position])).toEqual([
      ["ch-b", 1],
    ]);
    expect(round.chapters[0]?.blocks).toEqual([
      {
        id: "b1",
        kind: "paragraph",
        runs: [
          text("The keeper wrote"),
          {
            id: "fn",
            kind: "footnote",
            number: 1,
            label: "1",
            body: "Log entry kept",
          },
          text(" daily"),
          {
            id: "ref",
            kind: "citation",
            number: 2,
            label: "2",
            citation: source("cited", "Tide tables"),
          },
        ],
      },
      {
        id: "b-shared",
        kind: "picture",
        assetId: SHARED,
        caption: "Shared quay again",
        alt: "Alt Shared quay again",
        width: "medium",
      },
      { id: "b2", kind: "scene-break" },
    ]);
    const serialized = JSON.stringify(round);
    for (const secret of [
      "SECRET",
      "TRASHED",
      "Trashed picture",
      "Fog over the harbour",
      "Only in Arrival",
      "Only in Storm",
      "Gale",
      "A. Writer",
      "Drafting",
      "4000",
      "50000",
      "Afraid of the dark",
      "picture-placeholder",
      "activity",
      ONLY_A,
      ONLY_C,
      TRASHED,
    ])
      expect(serialized).not.toContain(secret);
  });

  test("lists each picture once, including one shared with an unselected chapter", () => {
    const book = fixture();
    const select = (ids: string[]) =>
      prepareRound(book, {
        name: "",
        selection: withChapters(NO_CHAPTERS, ids),
      }).assetIds;
    expect(select(["ch-b"])).toEqual([SHARED]);
    expect(select(["ch-a", "ch-b"])).toEqual([SHARED, ONLY_A]);
    expect(select(["ch-c"])).toEqual([ONLY_C]);
    expect(
      prepareRound(book, { name: "", selection: WHOLE_MANUSCRIPT }).assetIds,
    ).toEqual([SHARED, ONLY_A, ONLY_C]);
  });

  test("starts with private feedback and PDFs disabled", () => {
    const round = prepareRound(fixture(), {
      name: "Round",
      selection: WHOLE_MANUSCRIPT,
    });
    expect(round.settings).toEqual({ feedback: "private", pdf: "disabled" });
  });

  test("summarizes the prepared copy with the shared word count", () => {
    const source = roundSource(fixture());
    const whole = selectRound(source, {
      name: "",
      selection: WHOLE_MANUSCRIPT,
    });
    expect(whole.chapters.map((item) => item.words)).toEqual([9, 7, 4]);
    expect(roundSummary(whole)).toEqual({
      chapters: 3,
      words: 20,
      pictures: 4,
      captionsOnly: 0,
      footnotes: 1,
      sources: 1,
    });
    const none = selectRound(source, { name: "", selection: NO_CHAPTERS });
    expect(roundSummary(none)).toMatchObject({ chapters: 0, words: 0 });
    expect(none.assetIds).toEqual([]);
  });

  test("reports chosen chapters that have left the manuscript", () => {
    const book = fixture();
    const selection = withChapters(NO_CHAPTERS, ["ch-a", "ch-cut", "gone"]);
    const round = prepareRound(book, { name: "", selection });
    expect(round.chapters.map((item) => item.id)).toEqual(["ch-a"]);
    expect(round.absent).toBe(2);
  });

  test("never changes the book it reads", () => {
    const book = fixture();
    const before = JSON.stringify(book);
    const round = prepareRound(book, {
      name: "Round",
      selection: WHOLE_MANUSCRIPT,
    });
    const first = round.chapters[0]?.blocks[0];
    if (first && "runs" in first) first.runs[0] = text("changed");
    expect(JSON.stringify(book)).toBe(before);
  });
});

describe("round names", () => {
  test("require a name of bounded length", () => {
    expect(roundNameProblem("")).toMatch(/Name the round/);
    expect(roundNameProblem("   ")).toMatch(/Name the round/);
    expect(roundNameProblem("Spring readers")).toBeUndefined();
    expect(roundNameProblem("x".repeat(ROUND_NAME_MAX_LENGTH))).toBeUndefined();
    expect(roundNameProblem("x".repeat(ROUND_NAME_MAX_LENGTH + 1))).toMatch(
      /at most 120/,
    );
  });
});
