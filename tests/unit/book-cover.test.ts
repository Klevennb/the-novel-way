import { expect, it } from "vitest";
import { unzipSync } from "fflate";
import { bookAssetIds, savedWritingBookSchema } from "../../src/features/book";
import {
  createTransfer,
  decodeBackup,
  decodeTransfer,
  encodeBackup,
  encodeTransfer,
  transferHistory,
  snapshotAssetIds,
} from "../../src/features/recovery";
import { NOW, richSnapshot } from "./transfer-fixtures";
import { pictureAsset } from "./image-fixtures";

it("keeps older cover-free contracts and carries the cover of a recovery copy independently", async () => {
  const { snapshot } = await richSnapshot();
  const old = await decodeBackup(await encodeBackup(snapshot));
  expect(old.active.book.schemaVersion).toBe(12);
  expect(createTransfer(old, NOW).formatVersion).toBe(4);
  const asset = await pictureAsset({ name: "海.png" });
  snapshot.assets?.push(asset);
  const retained = snapshot.recovery[0];
  if (!retained) throw new Error("Missing history");
  retained.saved.book = {
    ...retained.saved.book,
    schemaVersion: 13,
    cover: { assetId: asset.metadata.id },
  };
  expect(bookAssetIds(snapshot.active.book).has(asset.metadata.id)).toBe(false);
  expect(snapshotAssetIds(snapshot).has(asset.metadata.id)).toBe(true);
  const bytes = await encodeBackup(snapshot);
  expect(
    JSON.parse(new TextDecoder().decode(unzipSync(bytes)["manifest.json"])),
  ).toMatchObject({ formatVersion: 6, schemaVersion: 12 });
  expect(await decodeBackup(bytes)).toEqual(snapshot);
  const transfer = decodeTransfer(
    encodeTransfer(createTransfer(snapshot, NOW)),
  );
  expect(transfer).toMatchObject({ formatVersion: 5, schemaVersion: 12 });
  expect(transfer.recovery[0]?.saved.book.cover).toMatchObject({
    omitted: { name: "海.png", sha256: asset.metadata.sha256 },
  });
  const metadata = new Map([[asset.metadata.id, asset.metadata]]);
  expect(
    transferHistory(transfer.recovery, snapshot.recovery, metadata),
  ).toEqual([]);
  const changed = structuredClone(transfer.recovery);
  const cover = changed[0]?.saved.book.cover;
  if (!cover || !("omitted" in cover)) throw new Error("Missing omitted cover");
  cover.omitted.sha256 = "0".repeat(64);
  expect(transferHistory(changed, transfer.recovery)).toEqual(changed);
  expect(transferHistory(changed, snapshot.recovery, metadata)).toEqual(
    changed,
  );
  expect(snapshotAssetIds(transfer).size).toBe(0);
  expect(() =>
    decodeTransfer(
      new TextEncoder().encode(
        JSON.stringify({ ...transfer, formatVersion: 4 }),
      ),
    ),
  ).toThrow();
});

it("rejects missing, corrupted, or inconsistent cover references", async () => {
  const { snapshot } = await richSnapshot();
  const cover = await pictureAsset();
  const book = snapshot.active.book;
  expect(
    savedWritingBookSchema.safeParse({
      ...snapshot.active,
      book: { ...book, schemaVersion: 13 },
    }).success,
  ).toBe(false);
  snapshot.active.book = {
    ...book,
    schemaVersion: 13,
    cover: { assetId: cover.metadata.id },
  };
  await expect(encodeBackup(snapshot)).rejects.toThrow(/picture files/);
  snapshot.assets?.push(cover);
  const transfer = createTransfer(snapshot, NOW);
  expect(transfer.active.book.cover).toHaveProperty("omitted");
  expect(JSON.stringify(transfer)).not.toContain(cover.metadata.id);
  const invalid = structuredClone(transfer);
  invalid.active.book.cover = { assetId: cover.metadata.id };
  expect(() => encodeTransfer(invalid)).toThrow();
  cover.original.fill(0);
  await expect(encodeBackup(snapshot)).rejects.toThrow(/hash/);
});
