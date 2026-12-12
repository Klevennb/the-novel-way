import { describe, expect, it, vi } from "vitest";
import { createWritingBook } from "../../src/features/book";
import {
  upgradeStoredBook,
  storageUpgradeState,
} from "../../src/features/recovery/storage-upgrade";
import type { BackupRepository } from "../../src/features/recovery";

const book = createWritingBook("UTC", {
  id: () => "id",
  now: () => "2026-12-11T12:00:00.000Z",
});
function legacy() {
  const old = { ...book };
  Reflect.deleteProperty(old, "mindMaps");
  return { revision: 4, book: { ...old, schemaVersion: 10 } };
}

describe("explicit stored book upgrade", () => {
  it("keeps current books current regardless of property order and refuses future contracts", () => {
    expect(storageUpgradeState({ revision: 4, book })).toBe("current");
    expect(storageUpgradeState({ book, revision: 4 })).toBe("current");
    expect(storageUpgradeState(null)).toBe("current");
    for (const changed of [
      { ...book, schemaVersion: 999 },
      { ...book, countVersion: 999 },
      {
        ...book,
        chapter: { ...book.chapter, document: { version: 999, blocks: [] } },
      },
    ])
      expect(storageUpgradeState({ revision: 4, book: changed })).toBe(
        "unsupported",
      );
  });
  it("stages a validated copy with a pre-migration safety point before activation", async () => {
    const order: string[] = [];
    const repository: BackupRepository = {
      snapshot: async () => ({ active: { revision: 4, book }, recovery: [] }),
      history: async () => [],
      candidates: async () => [],
      stage: vi.fn(async () => {
        order.push("stage");
        return "candidate";
      }),
      activate: vi.fn(async () => {
        order.push("activate");
      }),
    };
    expect(storageUpgradeState(legacy())).toBe("required");
    await upgradeStoredBook(legacy(), repository);
    expect(order).toEqual(["stage", "activate"]);
    expect(repository.stage).toHaveBeenCalledWith(
      { active: { revision: 4, book }, recovery: [] },
      { expected: { revision: 4, book }, reason: "pre-migration" },
    );
    await expect(
      upgradeStoredBook({ revision: 4, book }, repository),
    ).rejects.toThrow("cannot be upgraded");
    await expect(
      upgradeStoredBook({ book: { schemaVersion: 999 } }, repository),
    ).rejects.toThrow("cannot be upgraded");
    repository.snapshot = async () => null;
    await expect(upgradeStoredBook(legacy(), repository)).rejects.toThrow(
      "saved book changed",
    );
    repository.snapshot = async () => ({
      active: { revision: 5, book },
      recovery: [],
    });
    await expect(upgradeStoredBook(legacy(), repository)).rejects.toThrow(
      "saved book changed",
    );
  });
});
