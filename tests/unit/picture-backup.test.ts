import { expect, test } from "vitest";
import { strToU8, unzipSync, zipSync } from "fflate";
import { createWritingBook, type WritingBook } from "../../src/features/book";
import {
  decodeBackup,
  encodeBackup,
  snapshotAssetIds,
  type BackupSnapshot,
} from "../../src/features/recovery";
import { sha256Hex, type PictureAsset } from "../../src/features/media";
import { jpeg, pictureAsset } from "./image-fixtures";

function bookWith(assetId: string): WritingBook {
  let id = 0;
  const book = createWritingBook("UTC", {
    id: () => `book-${assetId}-${++id}`,
    now: () => "2026-12-09T12:00:00.000Z",
  });
  book.chapter.document.blocks.push({
    id: "pic",
    kind: "picture",
    assetId,
    caption: "",
    alt: "A harbour",
    decorative: false,
    width: "small",
  });
  book.notes.push({
    id: "picture-note",
    chapterId: book.chapter.id,
    title: "Light",
    body: "Private",
    anchor: { kind: "picture", blockId: "pic" },
  });
  return book;
}

async function fixture(): Promise<{
  snapshot: BackupSnapshot;
  assets: PictureAsset[];
}> {
  const live = await pictureAsset();
  const retained = await pictureAsset();
  return {
    assets: [live, retained],
    snapshot: {
      active: { revision: 3, book: bookWith(live.metadata.id) },
      recovery: [
        {
          id: "5d0c8a8e-3f43-4d1e-9a51-1b6b7f4f2a10",
          createdAt: "2026-12-09T12:00:00.000Z",
          saved: { revision: 1, book: bookWith(retained.metadata.id) },
        },
      ],
      assets: [live, retained],
    },
  };
}

/** Rebuild the manifest's file list after changing archive entries. */
async function repack(
  bytes: Uint8Array,
  change: (
    entries: Record<string, Uint8Array>,
    manifest: Record<string, unknown> & { files: { path: string }[] },
  ) => void,
) {
  const entries = unzipSync(bytes);
  const manifest = JSON.parse(
    new TextDecoder().decode(entries["manifest.json"]),
  );
  change(entries, manifest);
  manifest.files = await Promise.all(
    Object.entries(entries)
      .filter(([path]) => path !== "manifest.json")
      .map(async ([path, content]) => ({
        path,
        size: content.length,
        sha256: await sha256Hex(content),
      })),
  );
  entries["manifest.json"] = strToU8(JSON.stringify(manifest));
  return zipSync(entries);
}

test("full backups carry every referenced picture with hashes and notes", async () => {
  const { snapshot, assets } = await fixture();
  const bytes = await encodeBackup(snapshot);
  const entries = unzipSync(bytes);
  const manifest = JSON.parse(
    new TextDecoder().decode(entries["manifest.json"]),
  );
  expect(manifest.formatVersion).toBe(2);
  expect(manifest.assets).toEqual(assets.map((asset) => asset.metadata));
  for (const asset of assets) {
    expect(entries[`assets/${asset.metadata.id}/original`]).toEqual(
      asset.original,
    );
    expect(entries[`assets/${asset.metadata.id}/display`]).toEqual(
      asset.display,
    );
  }
  const decoded = await decodeBackup(bytes);
  expect(decoded).toEqual(snapshot);
  expect(snapshotAssetIds(decoded)).toEqual(
    new Set(assets.map((asset) => asset.metadata.id)),
  );
  expect(decoded.active.book.notes[0]?.anchor).toEqual({
    kind: "picture",
    blockId: "pic",
  });
});

test("export refuses missing, extra or corrupted picture files", async () => {
  const { snapshot, assets } = await fixture();
  const [live, retained] = assets;
  if (!live || !retained) throw new Error("Fixture changed");
  await expect(encodeBackup({ ...snapshot, assets: [live] })).rejects.toThrow(
    /picture files do not match/,
  );
  await expect(
    encodeBackup({ ...snapshot, assets: [...assets, await pictureAsset()] }),
  ).rejects.toThrow(/picture files do not match/);
  await expect(
    encodeBackup({
      ...snapshot,
      assets: [live, { ...retained, display: jpeg(4, 4) }],
    }),
  ).rejects.toThrow();
  await expect(
    encodeBackup({ ...snapshot, assets: [live, live] }),
  ).rejects.toThrow(/Duplicate picture/);
});

test.each([
  [
    "tampered picture bytes",
    (entries: Record<string, Uint8Array>, id: string) => {
      const original = entries[`assets/${id}/original`];
      if (!original) throw new Error("Fixture changed");
      const copy = new Uint8Array(original);
      copy[copy.length - 1] = (copy.at(-1) ?? 0) ^ 1;
      entries[`assets/${id}/original`] = copy;
    },
  ],
  [
    "a missing picture file",
    (entries: Record<string, Uint8Array>, id: string) => {
      delete entries[`assets/${id}/display`];
    },
  ],
  [
    "an unlisted picture file",
    (entries: Record<string, Uint8Array>) => {
      entries["assets/00000000-0000-4000-8000-000000000000/original"] = jpeg(
        2,
        2,
      );
    },
  ],
] as const)(
  "import rejects %s even with a rebuilt file list",
  async (_name, change) => {
    const { snapshot, assets } = await fixture();
    const id = assets[0]?.metadata.id ?? "";
    const bytes = await repack(await encodeBackup(snapshot), (entries) =>
      change(entries, id),
    );
    await expect(decodeBackup(bytes)).rejects.toThrow();
  },
);

test("format 1 packages restore when they need no pictures and fail when they do", async () => {
  const { snapshot } = await fixture();
  const plain: BackupSnapshot = {
    active: {
      revision: 1,
      book: createWritingBook("UTC", {
        id: () => crypto.randomUUID(),
        now: () => "2026-12-09T12:00:00.000Z",
      }),
    },
    recovery: [],
  };
  const asFormatOne = (bytes: Uint8Array) =>
    repack(bytes, (entries, manifest) => {
      manifest.formatVersion = 1;
      delete manifest.assets;
      for (const path of Object.keys(entries))
        if (path.startsWith("assets/")) delete entries[path];
    });
  expect(
    await decodeBackup(await asFormatOne(await encodeBackup(plain))),
  ).toEqual(plain);
  await expect(
    decodeBackup(await asFormatOne(await encodeBackup(snapshot))),
  ).rejects.toThrow(/picture files do not match/);
  // Format 1 never had an asset list; a declared one is malformed.
  await expect(
    decodeBackup(
      await repack(await encodeBackup(plain), (_entries, manifest) => {
        manifest.formatVersion = 1;
      }),
    ),
  ).rejects.toThrow();
});
