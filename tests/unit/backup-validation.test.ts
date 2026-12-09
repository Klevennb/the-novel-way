import { expect, test } from "vitest";
import { zipSync, unzipSync, strToU8 } from "fflate";
import { createWritingBook } from "../../src/features/book";
import {
  encodeBackup,
  decodeBackup,
  MAX_BACKUP_BYTES,
  MAX_BACKUP_ENTRIES,
  MAX_EXPANDED_BYTES,
  type BackupSnapshot,
} from "../../src/features/recovery";

function fixture(): BackupSnapshot {
  let id = 0;
  const book = createWritingBook("UTC", {
    id: () => `id-${++id}`,
    now: () => "2026-12-04T12:00:00.000Z",
  });
  book.chapter.document.blocks = [
    {
      id: "heading",
      kind: "heading",
      level: 2,
      runs: [{ text: "Café 星", marks: ["italic", "bold"] }],
    },
    { id: "quote", kind: "quotation", runs: [{ text: "Remember", marks: [] }] },
    { id: "scene", kind: "scene-break" },
    {
      id: "placeholder",
      kind: "picture-placeholder",
      description: "A future landscape",
    },
  ];
  book.activity = [
    {
      id: "operation",
      chapterId: book.chapter.id,
      occurredAt: "2026-12-04T12:00:00.000Z",
      date: "2026-12-04",
      before: 0,
      after: 3,
      countVersion: 1,
    },
  ];
  return { active: { revision: 7, book }, recovery: [] };
}

async function repack(
  change: (entries: Record<string, Uint8Array>) => void,
  rehash = false,
) {
  const entries = unzipSync(await encodeBackup(fixture()));
  change(entries);
  if (rehash) {
    const manifest = JSON.parse(
      new TextDecoder().decode(entries["manifest.json"]),
    );
    for (const file of manifest.files) {
      const bytes = entries[file.path];
      if (!bytes) throw new Error("Fixture entry missing");
      file.size = bytes.length;
      file.sha256 = Buffer.from(
        await crypto.subtle.digest("SHA-256", new Uint8Array(bytes)),
      ).toString("hex");
    }
    entries["manifest.json"] = strToU8(JSON.stringify(manifest));
  }
  return zipSync(entries);
}

test("formatting, semantic blocks and historical activity round-trip unchanged", async () => {
  expect(await decodeBackup(await encodeBackup(fixture()))).toEqual(fixture());
});

test.each([
  [
    "future format",
    (entries: Record<string, Uint8Array>) => {
      const manifest = JSON.parse(
        new TextDecoder().decode(entries["manifest.json"]),
      );
      manifest.formatVersion = 99;
      entries["manifest.json"] = strToU8(JSON.stringify(manifest));
    },
  ],
  [
    "hash mismatch",
    (entries: Record<string, Uint8Array>) => {
      const original = entries["book.json"];
      if (!original) throw new Error("Fixture entry missing");
      // Same-length, valid JSON: only the digest can detect this title change.
      entries["book.json"] = strToU8(
        new TextDecoder().decode(original).replace('"My book"', '"By book"'),
      );
    },
  ],
  [
    "missing required file",
    (entries: Record<string, Uint8Array>) => {
      delete entries["book.json"];
    },
  ],
  [
    "unexpected file",
    (entries: Record<string, Uint8Array>) => {
      entries["recovery/123.json"] = strToU8("{}");
    },
  ],
  [
    "unsafe path",
    (entries: Record<string, Uint8Array>) => {
      entries["../book.json"] = strToU8("{}");
    },
  ],
  [
    "missing manifest",
    (entries: Record<string, Uint8Array>) => {
      delete entries["manifest.json"];
    },
  ],
] as const)("rejects %s before import", async (_name, change) => {
  await expect(decodeBackup(await repack(change))).rejects.toThrow();
});

test.each([
  [
    "duplicate block IDs",
    (raw: BackupSnapshot) => {
      const block = raw.active.book.chapter?.document.blocks[0];
      if (block) raw.active.book.chapter?.document.blocks.push(block);
    },
  ],
  [
    "broken activity references",
    (raw: BackupSnapshot) => {
      const operation = raw.active.book.activity[0];
      if (operation) operation.chapterId = "absent";
    },
  ],
  [
    "future book schema",
    (raw: BackupSnapshot) => {
      Object.assign(raw.active.book, { schemaVersion: 99 });
    },
  ],
  [
    "missing picture asset",
    (raw: BackupSnapshot) => {
      raw.active.book.chapter?.document.blocks.push({
        id: "picture",
        kind: "picture",
        assetId: "missing",
        caption: "",
        alt: "",
        decorative: true,
        width: "full",
      });
    },
  ],
] as const)(
  "rejects a correctly hashed package with %s",
  async (_name, change) => {
    const bytes = await repack((entries) => {
      const raw = fixture();
      change(raw);
      entries["book.json"] = strToU8(JSON.stringify(raw.active));
    }, true);
    await expect(decodeBackup(bytes)).rejects.toThrow();
  },
);

test("rejects truncated, empty and oversized archives", async () => {
  const bytes = await encodeBackup(fixture());
  for (const input of [
    bytes.subarray(0, bytes.length - 5),
    new Uint8Array(),
    new Uint8Array(MAX_BACKUP_BYTES + 1),
  ])
    await expect(decodeBackup(input)).rejects.toThrow();
});

test("bounds declared expanded bytes and entry counts before decompression", async () => {
  // Declare an oversized expansion; it must be refused before inflating.
  const oversized = zipSync({ "book.json": strToU8("{}") });
  const view = new DataView(
    oversized.buffer,
    oversized.byteOffset,
    oversized.byteLength,
  );
  const central = view.getUint32(oversized.length - 6, true);
  view.setUint32(central + 24, MAX_EXPANDED_BYTES + 1, true);
  await expect(decodeBackup(oversized)).rejects.toThrow(/expanded limit/);
  const entries = Object.fromEntries(
    Array.from({ length: MAX_BACKUP_ENTRIES + 1 }, (_, i) => [
      `recovery/${i}.json`,
      strToU8("{}"),
    ]),
  );
  await expect(decodeBackup(zipSync(entries))).rejects.toThrow(/entry count/);
});

test("rejects duplicate archive paths and dishonest expansion sizes", async () => {
  const bytes = zipSync({
    "book.json": new Uint8Array(4096).fill(65),
    "boox.json": strToU8("{}"),
  });
  const duplicate = new Uint8Array(bytes);
  const pattern = strToU8("boox.json");
  for (let offset = 0; offset < duplicate.length - pattern.length; offset++) {
    if (pattern.every((byte, index) => duplicate[offset + index] === byte))
      duplicate[offset + 3] = 107;
  }
  await expect(decodeBackup(duplicate)).rejects.toThrow(/duplicate/);
  const dishonest = zipSync({ "book.json": new Uint8Array(4096).fill(65) });
  const view = new DataView(
    dishonest.buffer,
    dishonest.byteOffset,
    dishonest.byteLength,
  );
  view.setUint32(22, 1, true);
  const central = view.getUint32(dishonest.length - 6, true);
  view.setUint32(central + 24, 1, true);
  await expect(decodeBackup(dishonest)).rejects.toThrow(/declared size/);
});
