import { describe, expect, test } from "vitest";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import {
  createTransfer,
  decodeBackup,
  decodeTransfer,
  encodeBackup,
  encodeTransfer,
} from "../../src/features/recovery";
import { openWritingBook } from "../../src/features/book";
import { sha256Hex } from "../../src/features/media";
import { retainedHistory } from "./recovery-fixtures";

const LATER = "2027-01-05T08:00:00.000Z";
type Entries = Record<string, Uint8Array>;
const manifest = (entries: Entries) =>
  JSON.parse(strFromU8(entries["manifest.json"] ?? strToU8("{}"))) as {
    formatVersion: number;
  };
async function resigned(entries: Entries, change: (next: Entries) => void) {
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
const setFormat = (version: number) => (next: Entries) => {
  next["manifest.json"] = strToU8(
    JSON.stringify({ ...manifest(next), formatVersion: version }),
  );
};

describe("retained history in full backups", () => {
  test("restore point reasons, recovery and permanent removal round trip as format 5", async () => {
    const snapshot = await retainedHistory();
    expect(openWritingBook(snapshot.active).kind).toBe("editable");
    const archive = await encodeBackup(snapshot);
    expect(manifest(unzipSync(archive)).formatVersion).toBe(5);
    const decoded = await decodeBackup(archive);
    expect(decoded.active).toEqual(snapshot.active);
    expect(decoded.recovery).toEqual(expect.arrayContaining(snapshot.recovery));
    expect(decoded.active.book.activity.map((item) => item.kind)).toEqual(
      expect.arrayContaining(["chapter-removed", "chapter-recovered"]),
    );
  });

  test("packages without reasons keep the older format, so legacy copies stay pinned", async () => {
    const snapshot = await retainedHistory();
    const legacy = snapshot.recovery.map(({ reason: _reason, ...record }) => {
      void _reason;
      return record;
    });
    const archive = await encodeBackup({ ...snapshot, recovery: legacy });
    expect(manifest(unzipSync(archive)).formatVersion).toBe(2);
    const decoded = await decodeBackup(archive);
    expect(
      decoded.recovery.every((record) => record.reason === undefined),
    ).toBe(true);
  });

  test("reasons must match the declared format", async () => {
    const snapshot = await retainedHistory();
    const entries = unzipSync(await encodeBackup(snapshot));
    await expect(
      decodeBackup(await resigned(entries, setFormat(4))),
    ).rejects.toThrow();
    await expect(
      decodeBackup(await resigned(entries, setFormat(2))),
    ).rejects.toThrow(/reasons do not match/);
    const legacy = unzipSync(
      await encodeBackup({
        ...snapshot,
        recovery: snapshot.recovery.map(({ reason: _reason, ...record }) => {
          void _reason;
          return record;
        }),
      }),
    );
    await expect(
      decodeBackup(await resigned(legacy, setFormat(5))),
    ).rejects.toThrow(/reasons do not match/);
  });
});

describe("retained history in book transfers", () => {
  test("format 4 transfers keep reasons, recovery activity and permanent removal", async () => {
    const snapshot = await retainedHistory();
    const transfer = createTransfer(snapshot, LATER);
    expect(transfer.formatVersion).toBe(4);
    expect(transfer.schemaVersion).toBe(12);
    const decoded = decodeTransfer(encodeTransfer(transfer));
    expect(decoded.active).toEqual(snapshot.active);
    expect(decoded.recovery.map((record) => record.reason)).toEqual([
      "automatic",
      "pre-chapter-recovery",
    ]);
  });

  test("older transfer formats cannot carry reasons", async () => {
    const snapshot = await retainedHistory();
    const transfer = createTransfer(snapshot, LATER);
    const bytes = new TextEncoder().encode(
      JSON.stringify({ ...transfer, formatVersion: 3 }),
    );
    expect(() => decodeTransfer(bytes)).toThrow(/inconsistent/);
  });
});
