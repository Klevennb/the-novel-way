import { describe, expect, test } from "vitest";
import { bookAssetIds, type SavedWritingBook } from "../../src/features/book";
import {
  createTransfer,
  decodeBackup,
  decodeTransfer,
  describeOmissions,
  describeTransfer,
  encodeBackup,
  encodeTransfer,
  importTransfer,
  MAX_TRANSFER_BYTES,
  MAX_TRANSFER_DEPTH,
  nestingDepth,
  summarizeTransfer,
  transferHistory,
  TransferRejectedError,
  type BackupRepository,
  type BackupSnapshot,
  type BookTransfer,
  type RecoveryRecord,
  type StageOptions,
} from "../../src/features/recovery";
import { NOW, RETAINED_ID, richSnapshot } from "./transfer-fixtures";

const LATER = "2026-12-10T08:00:00.000Z";
function must<T>(value: T | null | undefined): T {
  if (value === null || value === undefined)
    throw new Error("Fixture value missing");
  return value;
}
const bytes = (value: unknown) =>
  new TextEncoder().encode(JSON.stringify(value));
function rejected(input: Uint8Array): string {
  try {
    decodeTransfer(input);
  } catch (error) {
    expect(error).toBeInstanceOf(TransferRejectedError);
    return error instanceof Error ? error.message : "";
  }
  throw new Error("The transfer was accepted");
}
const pictures = (saved: SavedWritingBook) =>
  [
    ...(saved.book.chapter ? [saved.book.chapter] : []),
    ...saved.book.remainingChapters,
    ...saved.book.trash.map((item) => item.chapter),
  ].flatMap((chapter) =>
    chapter.document.blocks.filter((block) => block.kind === "picture"),
  );

describe("exporting a book transfer", () => {
  test("omits every picture file but keeps identities, descriptions and source details", async () => {
    const { snapshot } = await richSnapshot();
    const transfer = createTransfer(snapshot, LATER);
    expect(transfer).toMatchObject({
      format: "the-novel-way-transfer",
      formatVersion: 4,
      schemaVersion: 12,
      documentVersion: 1,
      countVersion: 1,
      exportedAt: LATER,
      mediaPolicy: "omitted",
    });
    for (const saved of [
      transfer.active,
      ...transfer.recovery.map((item) => item.saved),
    ]) {
      expect(bookAssetIds(saved.book).size).toBe(0);
      expect(pictures(saved).every((block) => "omitted" in block)).toBe(true);
    }
    expect(pictures(transfer.active)).toEqual([
      {
        id: "pic-live",
        kind: "picture",
        caption: "The old light",
        alt: "A lighthouse on a cliff",
        decorative: false,
        width: "full",
        omitted: {
          name: "lighthouse.png",
          mediaType: "image/png",
          size: snapshot.assets?.[0]?.metadata.size,
          width: 4,
          height: 3,
          sha256: snapshot.assets?.[0]?.metadata.sha256,
        },
      },
      expect.objectContaining({
        id: "pic-cut",
        decorative: true,
        omitted: expect.objectContaining({ name: "cut.png" }),
      }),
    ]);
    // The retained copy names its own (older) picture file.
    expect(pictures(must(transfer.recovery[0]).saved)[0]).toMatchObject({
      id: "pic-live",
      omitted: { name: "older.png" },
    });
  });

  test("keeps all non-picture authoring material exactly", async () => {
    const { snapshot } = await richSnapshot();
    const { active } = createTransfer(snapshot, LATER);
    const withoutPictures = (saved: SavedWritingBook) =>
      JSON.stringify(saved, function (this: { kind?: string }, key, value) {
        return this.kind === "picture" && /^(assetId|omitted)$/.test(key)
          ? undefined
          : value;
      });
    expect(withoutPictures(active)).toBe(withoutPictures(snapshot.active));
    expect(active.book.notes.map((note) => note.anchor.kind)).toEqual([
      "chapter",
      "range",
      "picture",
      "picture",
    ]);
    expect(active.book.trash).toHaveLength(1);
    expect(active.book.activity).toEqual(snapshot.active.book.activity);
    expect(active.book.writingPreferences.font).toBe("mono");
  });

  test("leaves the source snapshot and its picture bytes untouched", async () => {
    const { snapshot } = await richSnapshot();
    const before = structuredClone(snapshot);
    createTransfer(snapshot, LATER);
    expect(snapshot).toEqual(before);
  });

  test("the file holds no picture bytes, data URLs or stored references", async () => {
    const { snapshot } = await richSnapshot();
    const text = new TextDecoder().decode(
      encodeTransfer(createTransfer(snapshot, LATER)),
    );
    expect(text).not.toMatch(/assetId|data:|base64|blob:|"original"|"display"/);
    expect(text).not.toMatch(/owner|generation|baseline/);
    for (const asset of snapshot.assets ?? [])
      expect(text).not.toContain(asset.metadata.id);
    expect(text).toContain("Only the author reads this");
  });

  test("a missing picture record stops the export", async () => {
    const { snapshot } = await richSnapshot();
    expect(() =>
      createTransfer({ ...snapshot, assets: snapshot.assets?.slice(1) }, LATER),
    ).toThrow(/transfer cannot be made/);
  });
});

describe("reading a book transfer", () => {
  test("round trips, and re-exporting an import keeps everything without dangling references", async () => {
    const { snapshot } = await richSnapshot();
    const transfer = createTransfer(snapshot, LATER);
    const decoded = decodeTransfer(encodeTransfer(transfer));
    expect(decoded).toEqual(transfer);
    const reexported = createTransfer(
      { active: decoded.active, recovery: decoded.recovery },
      NOW,
    );
    expect({ ...reexported, exportedAt: LATER }).toEqual(transfer);
  });

  test("a full backup of a transferred book needs no picture files", async () => {
    const { snapshot } = await richSnapshot();
    const transfer = createTransfer(snapshot, LATER);
    const backup: BackupSnapshot = {
      active: transfer.active,
      recovery: transfer.recovery,
    };
    expect(await decodeBackup(await encodeBackup(backup))).toEqual(backup);
  });

  test("refuses files that are not complete, current transfers", async () => {
    const { snapshot } = await richSnapshot();
    const valid: BookTransfer = createTransfer(snapshot, LATER);
    const encoded = encodeTransfer(valid);
    expect(rejected(encoded.slice(0, encoded.length / 2))).toMatch(
      /incomplete or damaged/,
    );
    expect(rejected(new Uint8Array([0xff, 0xfe, 0x00]))).toMatch(/UTF-8/);
    expect(rejected(bytes({ format: "the-novel-way-backup" }))).toMatch(
      /not a book transfer/,
    );
    expect(rejected(bytes({ ...valid, formatVersion: 5 }))).toMatch(
      /newer version/,
    );
    expect(rejected(bytes({ ...valid, schemaVersion: 13 }))).toMatch(
      /newer version/,
    );
    const futureBook = structuredClone(valid);
    Object.assign(futureBook.active.book, { schemaVersion: 13 });
    expect(rejected(bytes(futureBook))).toMatch(/newer version/);
    expect(rejected(bytes({ ...valid, formatVersion: 0 }))).toMatch(
      /not supported/,
    );
    const older = structuredClone(valid);
    Object.assign(older.active.book, { schemaVersion: 7 });
    expect(rejected(bytes(older))).toMatch(/not supported/);
  });

  test("refuses inconsistent content, stored picture references and duplicate history", async () => {
    const { snapshot } = await richSnapshot();
    const valid = createTransfer(snapshot, LATER);
    const stored = structuredClone(valid);
    must(stored.active.book.chapter).document.blocks[2] = {
      id: "pic-live",
      kind: "picture",
      assetId: "0f1e2d3c-4b5a-4968-8776-000000000099",
      caption: "",
      alt: "Matched by accident",
      decorative: false,
      width: "small",
    };
    // Activity and notes remain valid, so only the stored reference fails.
    expect(rejected(bytes(stored))).toMatch(/inconsistent/);
    const both = structuredClone(valid);
    Object.assign(must(must(both.active.book.chapter).document.blocks[2]), {
      assetId: "0f1e2d3c-4b5a-4968-8776-000000000099",
    });
    expect(rejected(bytes(both))).toMatch(/inconsistent/);
    const orphan = structuredClone(valid);
    must(orphan.active.book.notes[0]).chapterId = "missing";
    expect(rejected(bytes(orphan))).toMatch(/inconsistent/);
    const duplicate = structuredClone(valid);
    duplicate.recovery.push(must(duplicate.recovery[0]));
    expect(rejected(bytes(duplicate))).toMatch(/inconsistent/);
    const extra = { ...valid, thumbnails: [] };
    expect(rejected(bytes(extra))).toMatch(/inconsistent/);
  });

  test("bounds file size and nesting before parsing", () => {
    expect(rejected(new Uint8Array(MAX_TRANSFER_BYTES + 1))).toMatch(
      /larger than the 128 MiB/,
    );
    const deep = `${"[".repeat(MAX_TRANSFER_DEPTH + 1)}${"]".repeat(MAX_TRANSFER_DEPTH + 1)}`;
    expect(rejected(new TextEncoder().encode(deep))).toMatch(/nested too/);
    expect(nestingDepth('{"a":"[[[{{\\"]]","b":[{}]}')).toBe(3);
  });

  test("summarizes what an import brings and what needs reattaching", async () => {
    const { snapshot } = await richSnapshot();
    const summary = summarizeTransfer(createTransfer(snapshot, LATER));
    expect(summary).toEqual({
      title: "The Lighthouse",
      chapters: 2,
      omittedPictures: 2,
      retainedCopies: 1,
      reattach: [{ title: "Arrival", count: 1 }],
      trashedOmitted: 1,
    });
    expect(describeTransfer(summary)).toBe(
      "“The Lighthouse” · 2 chapters · 2 pictures not included · 1 retained recovery copy. Pictures not included: their places, captions, descriptions and notes are kept so you can reattach each file.",
    );
    expect(describeOmissions(summary)).toEqual([
      "Arrival: 1 picture to reattach from the Pictures panel",
      "Trash: 1 picture without files",
    ]);
  });
});

class RecordingRepository implements BackupRepository {
  readonly calls: string[] = [];
  staged?: { snapshot: BackupSnapshot; options?: StageOptions };
  constructor(private readonly local: RecoveryRecord[] = []) {}
  snapshot = () => Promise.resolve(null);
  history = () => Promise.resolve(structuredClone(this.local));
  candidates = () => Promise.resolve([]);
  stage(snapshot: BackupSnapshot, options?: StageOptions) {
    this.calls.push("stage");
    this.staged = { snapshot, options };
    return Promise.resolve("stage-1");
  }
  activate(id: string) {
    this.calls.push(`activate ${id}`);
    return Promise.resolve();
  }
}

describe("importing a book transfer", () => {
  test("into an empty installation, keeping history and adding no activity", async () => {
    const { snapshot } = await richSnapshot();
    const transfer = createTransfer(snapshot, LATER);
    const repository = new RecordingRepository();
    await importTransfer(repository, transfer, null);
    expect(repository.calls).toEqual(["stage", "activate stage-1"]);
    expect(repository.staged).toEqual({
      snapshot: { active: transfer.active, recovery: transfer.recovery },
      options: { expected: null },
    });
  });

  test("over a book only against its verified revision", async () => {
    const { snapshot } = await richSnapshot();
    const transfer = createTransfer(snapshot, LATER);
    const repository = new RecordingRepository();
    const verified = { kind: "verified" as const, saved: snapshot.active };
    await importTransfer(repository, transfer, verified);
    expect(repository.staged?.options).toEqual({
      expected: snapshot.active,
      reason: "pre-replacement",
    });
  });

  test("keeps a local retained copy instead of its picture-free transfer duplicate", async () => {
    const { snapshot } = await richSnapshot();
    const transfer = createTransfer(snapshot, LATER);
    const local = snapshot.recovery;
    expect(transferHistory(transfer.recovery, local)).toEqual([]);
    const repository = new RecordingRepository(local);
    await importTransfer(repository, transfer, null);
    expect(repository.staged?.snapshot.recovery).toEqual([]);
  });

  test("passes through new and genuinely conflicting retained copies", async () => {
    const { snapshot } = await richSnapshot();
    const transfer = createTransfer(snapshot, LATER);
    const incoming = must(transfer.recovery[0]);
    const other = { ...structuredClone(incoming), id: crypto.randomUUID() };
    const conflicting = structuredClone(must(snapshot.recovery[0]));
    conflicting.saved.book.title = "Edited elsewhere";
    expect(transferHistory([incoming, other], [conflicting])).toEqual([
      incoming,
      other,
    ]);
    const differentTime = { ...must(snapshot.recovery[0]), createdAt: LATER };
    expect(transferHistory([incoming], [differentTime])).toEqual([incoming]);
    expect(RETAINED_ID).toBe(incoming.id);
  });
});
