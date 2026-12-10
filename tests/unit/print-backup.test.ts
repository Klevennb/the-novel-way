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
import {
  defaultPrintLayout,
  type PrintLayout,
} from "../../src/features/print/content";
import { sha256Hex } from "../../src/features/media";
import { richSnapshot } from "./transfer-fixtures";

const LATER = "2026-12-10T08:00:00.000Z";
const print: PrintLayout = {
  ...defaultPrintLayout,
  trim: "5.5x8.5",
  font: "sans",
  pictureWidths: { small: 30, medium: 70 },
  frontMatter: { titlePage: true, contents: true },
};
/** A layout as stored before front matter was offered. */
const { frontMatter: _omitted, ...earlierPrint } = print;
void _omitted;
const reading: ReadingState = {
  preferences: { ...defaultReadingPreferences },
  position: null,
};

interface Manifest {
  formatVersion: number;
  files: { path: string; size: number; sha256: string }[];
}
const manifest = (entries: Record<string, Uint8Array>): Manifest =>
  JSON.parse(strFromU8(entries["manifest.json"] ?? strToU8("{}")));
async function resigned(
  entries: Record<string, Uint8Array>,
  change: (entries: Record<string, Uint8Array>) => void,
) {
  const next = { ...entries };
  change(next);
  const files = await Promise.all(
    Object.entries(next)
      .filter(([path]) => path !== "manifest.json")
      .map(async ([path, bytes]) => ({
        path,
        size: bytes.length,
        sha256: await sha256Hex(bytes),
      })),
  );
  next["manifest.json"] = strToU8(JSON.stringify({ ...manifest(next), files }));
  return zipSync(next);
}

describe("full backups of the print layout", () => {
  test("carry the layout as format 4, with or without reading state", async () => {
    const { snapshot } = await richSnapshot();
    for (const extra of [{ print }, { print, reading }]) {
      const archive = await encodeBackup({ ...snapshot, ...extra });
      const entries = unzipSync(archive);
      expect(manifest(entries).formatVersion).toBe(4);
      expect(Object.keys(entries)).toContain("print.json");
      const decoded = await decodeBackup(archive);
      expect(decoded.print).toEqual(print);
      expect(decoded.reading).toEqual(extra.reading);
      expect(decoded.active).toEqual(snapshot.active);
    }
  });

  test("restore a layout saved before front matter as printing none", async () => {
    const { snapshot } = await richSnapshot();
    const archive = await encodeBackup({ ...snapshot, print });
    const earlier = await resigned(unzipSync(archive), (entries) => {
      entries["print.json"] = strToU8(JSON.stringify(earlierPrint));
    });
    expect((await decodeBackup(earlier)).print).toEqual({
      ...print,
      frontMatter: { titlePage: false, contents: false },
    });
  });

  test("keep older formats when there is no layout", async () => {
    const { snapshot } = await richSnapshot();
    const withReading = unzipSync(await encodeBackup({ ...snapshot, reading }));
    expect(manifest(withReading).formatVersion).toBe(3);
    const plain = unzipSync(await encodeBackup(snapshot));
    expect(manifest(plain).formatVersion).toBe(2);
    expect(Object.keys(plain)).not.toContain("print.json");
  });

  test("refuse a layout that does not match the declared format", async () => {
    const { snapshot } = await richSnapshot();
    const layoutBytes = strToU8(JSON.stringify(print));
    const format3 = unzipSync(await encodeBackup({ ...snapshot, reading }));
    await expect(
      decodeBackup(
        await resigned(format3, (entries) => {
          entries["print.json"] = layoutBytes;
        }),
      ),
    ).rejects.toThrow(/print layout does not match/);
    const format4 = unzipSync(await encodeBackup({ ...snapshot, print }));
    await expect(
      decodeBackup(
        await resigned(format4, (entries) => {
          delete entries["print.json"];
        }),
      ),
    ).rejects.toThrow(/print layout does not match/);
    await expect(
      decodeBackup(
        await resigned(format4, (entries) => {
          entries["print.json"] = strToU8(
            JSON.stringify({ ...print, fontSize: 40 }),
          );
        }),
      ),
    ).rejects.toThrow();
    const corrupted = { ...format4, "print.json": strToU8("{}") };
    await expect(decodeBackup(zipSync(corrupted))).rejects.toThrow(
      /hash or size/,
    );
  });

  test("format 4 may omit reading state; format 3 still needs it", async () => {
    const { snapshot } = await richSnapshot();
    const format4 = unzipSync(
      await encodeBackup({ ...snapshot, print, reading }),
    );
    const withoutReading = await resigned(format4, (entries) => {
      delete entries["reading.json"];
    });
    expect((await decodeBackup(withoutReading)).reading).toBeUndefined();
    const format3 = unzipSync(await encodeBackup({ ...snapshot, reading }));
    await expect(
      decodeBackup(
        await resigned(format3, (entries) => {
          delete entries["reading.json"];
        }),
      ),
    ).rejects.toThrow(/reading settings do not match/);
  });
});

describe("book transfers of the print layout", () => {
  test("format 3 carries the layout, and older formats may not", async () => {
    const { snapshot } = await richSnapshot();
    const transfer = createTransfer({ ...snapshot, print }, LATER);
    expect(transfer.formatVersion).toBe(3);
    expect(decodeTransfer(encodeTransfer(transfer)).print).toEqual(print);
    expect("print" in createTransfer(snapshot, LATER)).toBe(false);
    for (const formatVersion of [1, 2]) {
      const older = new TextEncoder().encode(
        JSON.stringify({ ...transfer, formatVersion }),
      );
      expect(() => decodeTransfer(older)).toThrow(TransferRejectedError);
    }
    const invalid = new TextEncoder().encode(
      JSON.stringify({ ...transfer, print: { ...print, trim: "7x10" } }),
    );
    expect(() => decodeTransfer(invalid)).toThrow(/inconsistent/);
    const earlier = new TextEncoder().encode(
      JSON.stringify({ ...transfer, print: earlierPrint }),
    );
    expect(decodeTransfer(earlier).print?.frontMatter).toEqual({
      titlePage: false,
      contents: false,
    });
  });

  test("importing stages the transferred layout", async () => {
    const { snapshot } = await richSnapshot();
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
    await importTransfer(
      repository,
      createTransfer({ ...snapshot, print }, LATER),
      null,
    );
    expect(staged[0]?.print).toEqual(print);
    await importTransfer(repository, createTransfer(snapshot, LATER), null);
    expect(staged[1] && "print" in staged[1]).toBe(false);
  });
});
