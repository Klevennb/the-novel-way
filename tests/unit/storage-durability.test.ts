import { describe, expect, it } from "vitest";
import { BrowserStorageDurability } from "../../src/platform/browser/storage-durability";

describe("browser storage durability", () => {
  it("reports unsupported persistence without inventing a guarantee", async () => {
    const storage = new BrowserStorageDurability(undefined);
    expect(await storage.status()).toBe("unsupported");
    expect(await storage.request()).toBe("unsupported");
  });

  it("reports a denied request as best effort and lets the author retry", async () => {
    let granted = false;
    const storage = new BrowserStorageDurability({
      persisted: async () => granted,
      persist: async () => granted,
    });
    expect(await storage.status()).toBe("best-effort");
    expect(await storage.request()).toBe("best-effort");
    granted = true;
    expect(await storage.request()).toBe("persistent");
  });

  it("surfaces browser failures without treating them as denial", async () => {
    const storage = new BrowserStorageDurability({
      persisted: async () => false,
      persist: async () => {
        throw new Error("Storage permission unavailable");
      },
    });
    await expect(storage.request()).rejects.toThrow(
      "Storage permission unavailable",
    );
  });
});
