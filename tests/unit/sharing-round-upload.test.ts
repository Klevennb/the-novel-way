import { describe, expect, test } from "vitest";
import {
  planUpload,
  prepareRound,
  WHOLE_MANUSCRIPT,
  type PictureFiles,
  type PreparedRound,
  type SharedPictureFile,
} from "../../src/features/beta-reading";
import {
  publishedRound,
  readSharedChapter,
} from "../../src/features/beta-reading/published-copy";
import { chapterBody } from "../../src/features/beta-reading/round-upload";
import {
  createWritingBook,
  withCitations,
  type WritingBook,
  type WritingChapter,
} from "../../src/features/book";
import { NOW } from "./transfer-fixtures";

const QUAY = "0f1e2d3c-4b5a-4968-8776-00000000000a";
const LAMP = "0f1e2d3c-4b5a-4968-8776-00000000000b";

const text = (value: string) => ({ text: value, marks: [] });
const picture = (id: string, assetId: string) => ({
  id,
  kind: "picture" as const,
  assetId,
  caption: `Caption ${id}`,
  alt: `Alt ${id}`,
  decorative: false,
  width: "medium" as const,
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

/** Two chapters share a picture; one has a footnote, a citation and a heading. */
function book(extra: WritingChapter[] = []): WritingBook {
  let sequence = 0;
  const base = createWritingBook("UTC", {
    id: () => `id-${++sequence}`,
    now: () => NOW,
  });
  const chapters = [
    ...extra,
    chapter("ch-a", "Arrival", [
      { id: "a1", kind: "paragraph", runs: [text("Fog over the harbour")] },
      picture("a-quay", QUAY),
    ]),
    chapter("ch-b", "", [
      { id: "b0", kind: "heading", level: 2, runs: [text("Night")] },
      {
        id: "b1",
        kind: "paragraph",
        runs: [
          { text: "The lamp", marks: ["italic"] },
          { kind: "footnote", id: "fn-1", body: "Paraffin.\nSecond line." },
          { kind: "citation", id: "ref-1", citationId: "src-1" },
        ],
      },
      { id: "b2", kind: "scene-break" },
      { id: "b3", kind: "quotation", runs: [text("Hold fast.")] },
      picture("b-quay", QUAY),
      picture("b-lamp", LAMP),
    ]),
  ];
  const [first, ...rest] = chapters;
  if (!first) throw new Error("A book needs a chapter.");
  const withChapters: WritingBook = {
    ...base,
    title: "The Tidewater",
    chapter: first,
    remainingChapters: rest,
  };
  return withCitations(withChapters, [
    {
      id: "src-1",
      kind: "book",
      title: "Lights of the Coast",
      creators: "R. Keeper",
      publication: "Harbour Press",
      published: "1931",
      url: "",
      details: "",
    },
  ]);
}

const file = (seed: number): SharedPictureFile => ({
  mediaType: "image/jpeg",
  width: 64,
  height: 48,
  bytes: Uint8Array.from({ length: 512 }, (_, index) => (index + seed) % 256),
});
const files = (
  available: Record<string, SharedPictureFile> = {
    [QUAY]: file(1),
    [LAMP]: file(2),
  },
): PictureFiles => ({ read: async (assetId) => available[assetId] });

const prepared = (source = book()) =>
  prepareRound(source, { name: "Spring", selection: WHOLE_MANUSCRIPT });

async function plan(round: PreparedRound, pictures = files()) {
  const result = await planUpload(round, pictures);
  if (result.kind !== "ready") throw new Error(result.kind);
  return result.plan;
}

describe("planning an upload", () => {
  test("names each chapter and picture once, with private, PDF-free settings", async () => {
    const { manifest, parts } = await plan(prepared());
    expect(manifest.title).toBe("The Tidewater");
    expect(manifest.chapters.map((item) => [item.id, item.position])).toEqual([
      ["ch-a", 0],
      ["ch-b", 1],
    ]);
    expect(manifest.pictures.map((item) => item.assetId)).toEqual([QUAY, LAMP]);
    expect(manifest.settings).toEqual({ feedback: "private", pdf: "disabled" });
    // Two chapters and two pictures; the shared picture is one part.
    expect(parts.size).toBe(4);
    for (const entry of manifest.chapters)
      expect(parts.get(entry.sha256)?.body.byteLength).toBe(entry.size);
    expect(parts.get(manifest.pictures[0]?.sha256 ?? "")?.body).toEqual(
      file(1).bytes,
    );
  });

  test("the same copy always plans the same parts, so a retry matches", async () => {
    const first = await plan(prepared());
    const second = await plan(prepared());
    expect(second.manifest).toEqual(first.manifest);
  });

  test("inserting a chapter changes no other chapter's part", async () => {
    const before = await plan(prepared());
    const after = await plan(
      prepared(
        book([
          chapter("ch-0", "Prologue", [
            { id: "p1", kind: "paragraph", runs: [text("Before it all.")] },
          ]),
        ]),
      ),
    );
    const hashes = (manifest: typeof before.manifest) =>
      Object.fromEntries(
        manifest.chapters.map((item) => [item.id, item.sha256]),
      );
    expect(hashes(after.manifest)).toMatchObject(hashes(before.manifest));
    expect(
      after.manifest.chapters.find((item) => item.id === "ch-a")?.position,
    ).toBe(1);
  });

  test("a missing picture stops the plan instead of being skipped", async () => {
    expect(await planUpload(prepared(), files({ [QUAY]: file(1) }))).toEqual({
      kind: "pictures-unavailable",
      count: 1,
    });
  });

  test("a chapter larger than the service accepts stops the plan", async () => {
    const huge = chapter("ch-huge", "Huge", [
      { id: "h1", kind: "paragraph", runs: [text("word ".repeat(400_000))] },
    ]);
    const round = prepareRound(book([huge]), {
      name: "Too big",
      selection: { kind: "chapters", chapterIds: ["ch-huge"] },
    });
    expect(await planUpload(round, files())).toEqual({ kind: "too-large" });
  });
});

describe("reading the published copy back", () => {
  test("every reader-facing element survives the round trip", async () => {
    const round = prepared();
    const { manifest } = await plan(round);
    const pictures = new Set(manifest.pictures.map((item) => item.assetId));
    const chapters = round.chapters.map((item, index) => {
      const entry = manifest.chapters[index];
      if (!entry) throw new Error("No manifest entry");
      return readSharedChapter(
        new TextDecoder().decode(chapterBody(item)),
        entry,
        pictures,
      );
    });
    const record = {
      round: {
        id: "0f1e2d3c-4b5a-4968-8776-0000000000ff",
        name: "Spring",
        state: "open" as const,
        createdAt: NOW,
        publishedAt: NOW,
        closedAt: null,
        closesAt: null,
        reopenedAt: null,
        readers: 0,
        chapters: 2,
        words: 0,
        pictures: 2,
      },
      manifest,
    };
    const rebuilt = publishedRound(
      record,
      chapters.flatMap((item) => item ?? []),
    );
    expect(rebuilt.chapters).toEqual(round.chapters);
    expect(rebuilt.assetIds).toEqual(round.assetIds);
    expect(rebuilt.settings).toEqual(round.settings);
  });

  test("a chapter that is not the one named, or shows unlisted pictures, is refused", async () => {
    const round = prepared();
    const { manifest } = await plan(round);
    const [first, second] = manifest.chapters;
    if (!first || !second) throw new Error("Missing chapters");
    const [shown] = round.chapters;
    if (!shown) throw new Error("Missing chapter");
    const body = new TextDecoder().decode(chapterBody(shown));
    const all = new Set([QUAY, LAMP]);
    expect(readSharedChapter(body, first, all)).toBeDefined();
    expect(readSharedChapter(body, second, all)).toBeUndefined();
    expect(readSharedChapter(body, first, new Set([LAMP]))).toBeUndefined();
    expect(readSharedChapter("{not json", first, all)).toBeUndefined();
    const unknownBlock = JSON.stringify({
      id: "ch-a",
      title: "Arrival",
      blocks: [{ id: "x", kind: "placeholder", text: "Private" }],
    });
    expect(readSharedChapter(unknownBlock, first, all)).toBeUndefined();
    const extraField = JSON.stringify({
      id: "ch-a",
      title: "Arrival",
      blocks: [],
      notes: "Private",
    });
    expect(readSharedChapter(extraField, first, all)).toBeUndefined();
  });
});
