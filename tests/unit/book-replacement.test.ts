import { describe, expect, test } from "vitest";
import {
  createStartingBook,
  createWritingBook,
  isNewWritingBook,
  type SavedWritingBook,
  type WritingBook,
} from "../../src/features/book";
import {
  decodeBackup,
  encodeBackup,
  startAnotherBook,
  verifyReplacementBackup,
  type BackupRepository,
  type BackupSnapshot,
  type StageOptions,
  type VerifiedReplacement,
} from "../../src/features/recovery";
import { pictureAsset } from "./image-fixtures";

const NOW = "2026-12-09T12:00:00.000Z";
function ports(prefix: string) {
  let id = 0;
  return { id: () => `${prefix}-${++id}`, now: () => NOW };
}
function savedBook(revision = 4): SavedWritingBook {
  const book = createWritingBook("UTC", ports("current"));
  book.title = "Current book";
  return { revision, book };
}
async function withPicture(): Promise<BackupSnapshot> {
  const asset = await pictureAsset();
  const active = savedBook();
  active.book.chapter?.document.blocks.push({
    id: "pic",
    kind: "picture",
    assetId: asset.metadata.id,
    caption: "",
    alt: "A harbour",
    decorative: false,
    width: "small",
  });
  return { active, recovery: [], assets: [asset] };
}
const reason = (check: ReturnType<typeof verifyReplacementBackup>) =>
  check.kind === "rejected" ? check.reason : "verified";

describe("verifying a selected backup before starting another book", () => {
  test("accepts a decoded download of the exact saved revision and its pictures", async () => {
    const current = await withPicture();
    const selected = await decodeBackup(await encodeBackup(current));
    expect(verifyReplacementBackup(current, selected)).toEqual({
      kind: "verified",
      saved: current.active,
    });
  });

  test("retained recovery copies stay local and are not required in the package", () => {
    const active = savedBook();
    const current: BackupSnapshot = {
      active,
      recovery: [
        {
          id: "5d0c8a8e-3f43-4d1e-9a51-1b6b7f4f2a10",
          createdAt: NOW,
          saved: active,
        },
      ],
    };
    expect(
      verifyReplacementBackup(current, { active, recovery: [] }).kind,
    ).toBe("verified");
  });

  test("refuses when there is no active book", () => {
    const selected = { active: savedBook(), recovery: [] };
    expect(reason(verifyReplacementBackup(null, selected))).toMatch(
      /no active book/,
    );
  });

  test("refuses a backup of a different book", () => {
    const current = { active: savedBook(), recovery: [] };
    const other = {
      revision: 4,
      book: createWritingBook("UTC", ports("other")),
    };
    expect(
      reason(verifyReplacementBackup(current, { active: other, recovery: [] })),
    ).toMatch(/different book/);
  });

  test("refuses an earlier revision and same-revision content that differs", () => {
    const current = { active: savedBook(5), recovery: [] };
    const earlier = { active: savedBook(4), recovery: [] };
    expect(reason(verifyReplacementBackup(current, earlier))).toMatch(
      /latest saved writing/,
    );
    const edited = structuredClone(current);
    edited.active.book.title = "Edited after download";
    expect(reason(verifyReplacementBackup(current, edited))).toMatch(
      /latest saved writing/,
    );
  });

  test("refuses missing or different picture files", async () => {
    const current = await withPicture();
    const pictureFree = { active: current.active, recovery: current.recovery };
    expect(reason(verifyReplacementBackup(current, pictureFree))).toMatch(
      /picture file/,
    );
    const altered = structuredClone(current);
    const asset = altered.assets?.[0];
    if (!asset) throw new Error("fixture asset missing");
    asset.metadata.sha256 = "0".repeat(64);
    expect(reason(verifyReplacementBackup(current, altered))).toMatch(
      /picture file/,
    );
  });
});

describe("a newly started book", () => {
  test("templates produce new books; writing, activity or trash do not", () => {
    const book = createStartingBook(
      { title: "Next", author: "", template: "three-act", goal: null },
      "UTC",
      ports("next"),
    );
    expect(isNewWritingBook(book)).toBe(true);
    const written = structuredClone(book);
    written.chapter?.document.blocks.splice(0, 1, {
      id: "p",
      kind: "paragraph",
      runs: [{ text: "Words", marks: [] }],
    });
    expect(isNewWritingBook(written)).toBe(false);
    const active = structuredClone(book);
    active.activity.push({
      id: "a",
      chapterId: book.chapter?.id ?? "",
      occurredAt: NOW,
      date: "2026-12-09",
      before: 0,
      after: 0,
      countVersion: 1,
    });
    expect(isNewWritingBook(active)).toBe(false);
  });
});

class RecordingRepository implements BackupRepository {
  readonly calls: string[] = [];
  staged?: { snapshot: BackupSnapshot; options?: StageOptions };
  failStage?: Error;
  snapshot = () => Promise.resolve(null);
  history = () => Promise.resolve([]);
  candidates = () => Promise.resolve([]);
  stage(snapshot: BackupSnapshot, options?: StageOptions) {
    this.calls.push("stage");
    if (this.failStage) return Promise.reject(this.failStage);
    this.staged = { snapshot, options };
    return Promise.resolve("stage-1");
  }
  activate(id: string) {
    this.calls.push(`activate ${id}`);
    return Promise.resolve();
  }
}

describe("starting another book", () => {
  const verified: VerifiedReplacement = {
    kind: "verified",
    saved: savedBook(),
  };
  const next = (): WritingBook =>
    createStartingBook(
      { title: "Next", author: "", template: "light", goal: null },
      "UTC",
      ports("next"),
    );

  test("stages only the new book against the verified revision, then activates it", async () => {
    const repository = new RecordingRepository();
    const book = next();
    await startAnotherBook(repository, verified, book);
    expect(repository.calls).toEqual(["stage", "activate stage-1"]);
    expect(repository.staged?.snapshot).toEqual({
      active: { revision: 0, book },
      recovery: [],
    });
    expect(repository.staged?.options).toEqual({
      expected: verified.saved,
      reason: "pre-replacement",
    });
  });

  test("refuses a book with writing history and never stages it", async () => {
    const repository = new RecordingRepository();
    const book = next();
    book.activity.push({
      id: "carried-history",
      chapterId: book.chapter?.id ?? "",
      occurredAt: NOW,
      date: "2026-12-09",
      before: 0,
      after: 0,
      countVersion: 1,
    });
    await expect(startAnotherBook(repository, verified, book)).rejects.toThrow(
      /no writing history/,
    );
    expect(repository.calls).toEqual([]);
  });

  test("a staging failure never activates", async () => {
    const repository = new RecordingRepository();
    repository.failStage = new Error("QuotaExceededError");
    await expect(
      startAnotherBook(repository, verified, next()),
    ).rejects.toThrow();
    expect(repository.calls).toEqual(["stage"]);
  });
});
