import { describe, expect, test } from "vitest";
import {
  printPageCounts,
  printPagesState,
} from "../../src/features/progress/print-pages";
import {
  PrintService,
  type PrintGenerator,
  type PrintSnapshot,
  type PublishedArtifact,
} from "../../src/features/print/print-service";
import type { PrintArtifact } from "../../src/features/print/artifact";
import type { PrintInput } from "../../src/features/print/print-input";
import { defaultPrintLayout } from "../../src/features/print/print-layout";

const MADE = "2026-12-10T09:30:00.000Z";
const artifact = (
  key: string,
  frontMatterPages: number,
  ranges: [number, number][],
): PrintArtifact => ({
  key,
  bytes: new Uint8Array([37, 80, 68, 70]),
  totalPages: ranges.at(-1)?.[1] ?? frontMatterPages,
  frontMatterPages,
  chapters: ranges.map(([start, end], index) => ({
    id: `c${index + 1}`,
    title: `Chapter ${index + 1}`,
    start,
    end,
  })),
  passes: 1,
  elapsedMs: 1,
});
const published = (made: PrintArtifact, revision = 4): PublishedArtifact => ({
  artifact: made,
  source: { revision },
  madeAt: MADE,
});
const snapshot = (change: Partial<PrintSnapshot> = {}): PrintSnapshot => ({
  activity: { kind: "idle" },
  current: undefined,
  previous: undefined,
  ...change,
});

describe("print page counts", () => {
  test.each([
    [
      "no front matter",
      0,
      [
        [1, 3],
        [4, 4],
      ],
    ],
    [
      "title page",
      1,
      [
        [2, 4],
        [5, 5],
      ],
    ],
    [
      "contents",
      1,
      [
        [2, 3],
        [4, 6],
      ],
    ],
    [
      "title page and contents",
      2,
      [
        [3, 3],
        [4, 9],
      ],
    ],
  ] as [string, number, [number, number][]][])(
    "%s: front matter plus chapter pages equals the total",
    (_, front, ranges) => {
      const counts = printPageCounts(published(artifact("k", front, ranges)));
      expect(counts).toBeDefined();
      if (!counts) return;
      expect(counts.frontMatterPages).toBe(front);
      expect(
        counts.chapters.reduce((sum, chapter) => sum + chapter.pages, front),
      ).toBe(counts.totalPages);
      expect(counts.revision).toBe(4);
    },
  );

  test("title-only chapters each count their single page", () => {
    const counts = printPageCounts(
      published(
        artifact("k", 0, [
          [1, 1],
          [2, 2],
          [3, 3],
        ]),
      ),
    );
    expect(counts?.chapters.map((chapter) => chapter.pages)).toEqual([1, 1, 1]);
    expect(counts?.totalPages).toBe(3);
  });

  test("counts that do not add up are never shown", () => {
    const broken = { ...artifact("k", 1, [[2, 3]]), totalPages: 7 };
    expect(printPageCounts(published(broken))).toBeUndefined();
    const empty = {
      ...artifact("k", 0, [[1, 1]]),
      chapters: [{ id: "c1", title: "A", start: 2, end: 1 }],
      totalPages: 0,
    };
    expect(printPageCounts(published(empty))).toBeUndefined();
    expect(
      printPagesState(snapshot({ current: published(broken) }), 4),
    ).toMatchObject({ kind: "failed", retryable: true });
    expect(
      printPagesState(snapshot({ current: published(broken) }), 4),
    ).not.toHaveProperty("counts");
  });
});

describe("print pages state", () => {
  const made = published(artifact("k", 1, [[2, 5]]));

  test("shows Calculating, never a guess, before the first PDF", () => {
    for (const activity of [
      { kind: "idle" },
      { kind: "waiting" },
      { kind: "generating", progress: undefined },
    ] as const)
      expect(printPagesState(snapshot({ activity }), 1)).toEqual({
        kind: "calculating",
      });
  });

  test("is current only for the PDF of the revision whose words are shown", () => {
    expect(printPagesState(snapshot({ current: made }), 4)).toMatchObject({
      kind: "current",
      counts: { totalPages: 5, revision: 4 },
    });
    expect(printPagesState(snapshot({ current: made }), undefined).kind).toBe(
      "current",
    );
    // Words from a newer save: pages are not confirmed for them yet.
    expect(printPagesState(snapshot({ current: made }), 5).kind).toBe(
      "out-of-date",
    );
  });

  test("labels an earlier PDF's counts out of date while recalculating", () => {
    for (const activity of [
      { kind: "waiting" },
      { kind: "generating", progress: { stage: "laying-out", pass: 1 } },
      { kind: "idle" },
    ] as const)
      expect(
        printPagesState(snapshot({ activity, previous: made }), 5),
      ).toMatchObject({ kind: "out-of-date", counts: { revision: 4 } });
  });

  test("reports failures with any last-known counts", () => {
    expect(
      printPagesState(
        snapshot({ activity: { kind: "failed", message: "Fonts." } }),
        4,
      ),
    ).toEqual({ kind: "failed", message: "Fonts.", retryable: true });
    expect(
      printPagesState(
        snapshot({
          activity: { kind: "failed", message: "Fonts." },
          previous: made,
        }),
        5,
      ),
    ).toMatchObject({ kind: "failed", counts: { revision: 4 } });
    expect(
      printPagesState(snapshot({ activity: { kind: "cancelled" } }), 4),
    ).toMatchObject({ kind: "failed", retryable: true });
    expect(
      printPagesState(
        snapshot({
          activity: { kind: "unavailable", message: "Add a chapter." },
          previous: made,
        }),
        4,
      ),
    ).toMatchObject({
      kind: "failed",
      message: "Add a chapter.",
      retryable: false,
      counts: { totalPages: 5 },
    });
    expect(
      printPagesState(snapshot({ current: made }), 4, "Storage failed."),
    ).toMatchObject({
      kind: "failed",
      message: "Storage failed.",
      retryable: true,
      counts: { totalPages: 5 },
    });
  });
});

describe("print pages through the print service", () => {
  const input = (title: string): PrintInput => ({
    manuscript: { title, chapters: [{ id: "c1", title: "One", blocks: [] }] },
    pictures: [],
    layout: defaultPrintLayout,
  });
  function harness() {
    const runs: {
      key: string;
      resolve(value: PrintArtifact): void;
      reject(error: unknown): void;
    }[] = [];
    const generate: PrintGenerator = (value) =>
      new Promise((resolve, reject) =>
        runs.push({ key: value.manuscript.title, resolve, reject }),
      );
    const service = new PrintService(
      generate,
      { set: (run) => run(), clear: () => {} },
      () => MADE,
    );
    const ask = (key: string, revision: number) =>
      service.request(key, input(key), { revision });
    return { service, runs, ask };
  }
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

  test("moves calculating → current → out of date → current, ignoring late PDFs", async () => {
    const { service, runs, ask } = harness();
    const state = (revision: number) =>
      printPagesState(service.snapshot(), revision);
    ask("k1", 1);
    expect(state(1).kind).toBe("calculating");
    runs[0]?.resolve(artifact("k1", 0, [[1, 2]]));
    await settle();
    expect(state(1)).toMatchObject({
      kind: "current",
      counts: { totalPages: 2 },
    });

    // A layout or manuscript change supersedes k1; k2 then k3 are wanted.
    ask("k2", 2);
    expect(state(2)).toMatchObject({
      kind: "out-of-date",
      counts: { revision: 1 },
    });
    ask("k3", 3);
    // The superseded run finishes late: it must not update the counts.
    runs[1]?.resolve(artifact("k2", 1, [[2, 9]]));
    await settle();
    expect(state(3)).toMatchObject({
      kind: "out-of-date",
      counts: { revision: 1, totalPages: 2 },
    });
    runs[2]?.resolve(artifact("k3", 2, [[3, 4]]));
    await settle();
    expect(state(3)).toMatchObject({
      kind: "current",
      counts: { revision: 3, totalPages: 4, frontMatterPages: 2 },
    });
  });

  test("a failure keeps last-known counts out of date, and retry recovers", async () => {
    const { service, runs, ask } = harness();
    ask("k1", 1);
    runs[0]?.resolve(artifact("k1", 0, [[1, 3]]));
    await settle();
    ask("k2", 2);
    runs[1]?.reject(new Error("The print fonts cannot draw U+1F600."));
    await settle();
    expect(printPagesState(service.snapshot(), 2)).toMatchObject({
      kind: "failed",
      message: "The print fonts cannot draw U+1F600.",
      counts: { revision: 1, totalPages: 3 },
    });
    service.retry();
    runs[2]?.resolve(artifact("k2", 0, [[1, 4]]));
    await settle();
    expect(printPagesState(service.snapshot(), 2)).toMatchObject({
      kind: "current",
      counts: { revision: 2, totalPages: 4 },
    });
  });

  test("a later revision that prints identically keeps the same current pages", async () => {
    const { service, runs, ask } = harness();
    ask("k1", 1);
    runs[0]?.resolve(artifact("k1", 0, [[1, 3]]));
    await settle();
    // A note or status change: new revision, same print key.
    ask("k1", 2);
    expect(printPagesState(service.snapshot(), 2)).toMatchObject({
      kind: "current",
      counts: { revision: 2 },
    });
    expect(runs).toHaveLength(1);
  });
});
