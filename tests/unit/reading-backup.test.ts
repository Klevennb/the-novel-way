import { describe, expect, test } from "vitest";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import {
  createTransfer,
  decodeBackup,
  decodeTransfer,
  encodeBackup,
  encodeTransfer,
  importTransfer,
  TransferRejectedError,
  type BackupRepository,
  type BackupSnapshot,
} from "../../src/features/recovery";
import {
  defaultReadingPreferences,
  type ReadingState,
} from "../../src/features/reader";
import { sha256Hex } from "../../src/features/media";
import { richSnapshot } from "./transfer-fixtures";

const LATER = "2026-12-10T08:00:00.000Z";
const reading: ReadingState = {
  preferences: { ...defaultReadingPreferences, font: "sans", size: 24 },
  fixed: { artifactKey: "pdf-key", pageIndex: 4 },
  position: {
    chapterId: "book-ch1",
    chapterIndex: 0,
    blockId: "p1",
    blockIndex: 1,
    offset: 5,
  },
};

interface Manifest {
  formatVersion: number;
  files: { path: string; size: number; sha256: string }[];
}
const manifest = (entries: Record<string, Uint8Array>): Manifest =>
  JSON.parse(strFromU8(entries["manifest.json"] ?? strToU8("{}")));
/** Re-sign the manifest after changing entries, as a crafted file would. */
function signed(entries: Record<string, Uint8Array>, files: Manifest["files"]) {
  entries["manifest.json"] = strToU8(
    JSON.stringify({ ...manifest(entries), files }),
  );
  return zipSync(entries);
}
async function withEntry(archive: Uint8Array, path: string, value: unknown) {
  const entries = unzipSync(archive);
  const bytes = strToU8(JSON.stringify(value));
  entries[path] = bytes;
  const files = manifest(entries).files.filter((file) => file.path !== path);
  files.push({ path, size: bytes.length, sha256: await sha256Hex(bytes) });
  return signed(entries, files);
}
async function withoutEntry(entries: Record<string, Uint8Array>, path: string) {
  const remaining = { ...entries };
  delete remaining[path];
  return signed(
    remaining,
    manifest(remaining).files.filter((file) => file.path !== path),
  );
}

describe("full backups of reading state", () => {
  test("carry reader settings and place beside the book as format 3", async () => {
    const { snapshot } = await richSnapshot();
    const archive = await encodeBackup({ ...snapshot, reading });
    const entries = unzipSync(archive);
    expect(Object.keys(entries)).toContain("reading.json");
    expect(manifest(entries).formatVersion).toBe(3);
    const decoded = await decodeBackup(archive);
    expect(decoded.reading).toEqual(reading);
    expect(decoded.active).toEqual(snapshot.active);
  });

  test("stay format 2 without reading state, so older apps restore them", async () => {
    const { snapshot } = await richSnapshot();
    const archive = await encodeBackup(snapshot);
    const entries = unzipSync(archive);
    expect(Object.keys(entries)).not.toContain("reading.json");
    expect(manifest(entries).formatVersion).toBe(2);
    expect((await decodeBackup(archive)).reading).toBeUndefined();
  });

  test("refuse reading state that does not match the declared format", async () => {
    const { snapshot } = await richSnapshot();
    const format2 = await withEntry(
      await encodeBackup(snapshot),
      "reading.json",
      reading,
    );
    await expect(decodeBackup(format2)).rejects.toThrow(/match its format/);
    const format3 = unzipSync(await encodeBackup({ ...snapshot, reading }));
    const missing = await withoutEntry(format3, "reading.json");
    await expect(decodeBackup(missing)).rejects.toThrow(/match its format/);
    const invalid = await withEntry(zipSync(format3), "reading.json", {
      preferences: { theme: "dark" },
      position: null,
    });
    await expect(decodeBackup(invalid)).rejects.toThrow();
  });

  test("still verify the reading entry's hash", async () => {
    const { snapshot } = await richSnapshot();
    const entries = unzipSync(await encodeBackup({ ...snapshot, reading }));
    entries["reading.json"] = strToU8(
      JSON.stringify({ ...reading, position: null }),
    );
    await expect(decodeBackup(zipSync(entries))).rejects.toThrow(
      /hash or size/,
    );
  });
});

describe("book transfers of reading state", () => {
  test("current transfers carry reader settings and place", async () => {
    const { snapshot } = await richSnapshot();
    const transfer = createTransfer({ ...snapshot, reading }, LATER);
    expect(transfer.formatVersion).toBe(3);
    expect(decodeTransfer(encodeTransfer(transfer)).reading).toEqual(reading);
    const format2 = new TextEncoder().encode(
      JSON.stringify({ ...transfer, formatVersion: 2 }),
    );
    expect(decodeTransfer(format2).reading).toEqual(reading);
    const without = createTransfer(snapshot, LATER);
    expect("reading" in without).toBe(false);
  });

  test("format 1 transfers still import, without reading state", async () => {
    const { snapshot } = await richSnapshot();
    const current = createTransfer(snapshot, LATER);
    const older = { ...current, formatVersion: 1 };
    const bytes = new TextEncoder().encode(JSON.stringify(older));
    expect(decodeTransfer(bytes).formatVersion).toBe(1);
    const mixed = new TextEncoder().encode(
      JSON.stringify({ ...older, reading }),
    );
    expect(() => decodeTransfer(mixed)).toThrow(TransferRejectedError);
  });

  test("invalid reading state makes a transfer inconsistent", async () => {
    const { snapshot } = await richSnapshot();
    const transfer = createTransfer({ ...snapshot, reading }, LATER);
    const bytes = new TextEncoder().encode(
      JSON.stringify({ ...transfer, reading: { ...reading, position: 3 } }),
    );
    expect(() => decodeTransfer(bytes)).toThrow(/inconsistent/);
  });

  test("importing stages the transferred reading state", async () => {
    const { snapshot } = await richSnapshot();
    const transfer = createTransfer({ ...snapshot, reading }, LATER);
    const staged: BackupSnapshot[] = [];
    const repository: BackupRepository = {
      snapshot: async () => null,
      history: async () => [],
      stage: async (value) => {
        staged.push(value);
        return "stage";
      },
      activate: async () => {},
      candidates: async () => [],
    };
    await importTransfer(repository, transfer, null);
    expect(staged[0]?.reading).toEqual(reading);
    await importTransfer(repository, createTransfer(snapshot, LATER), null);
    expect(staged[1] && "reading" in staged[1]).toBe(false);
  });
});
