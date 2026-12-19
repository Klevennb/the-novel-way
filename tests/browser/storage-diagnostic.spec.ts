import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";
import { readFile } from "node:fs/promises";

test("normal adapters refuse a future database even when its book looks compatible", async ({
  page,
}) => {
  await openBook(page);
  const result = await page.evaluate(async () => {
    const paths = {
      writing: "/src/platform/browser/writing-repository.ts",
      book: "/src/features/book/index.ts",
    };
    const {
      BrowserWritingRepository,
    }: typeof import("../../src/platform/browser/writing-repository") =
      await import(paths.writing);
    const { createWritingBook }: typeof import("../../src/features/book") =
      await import(paths.book);
    const name = `compatible-looking-future-${crypto.randomUUID()}`;
    const writer = new BrowserWritingRepository(name);
    const saved = await writer.create(
      createWritingBook("UTC", {
        id: () => crypto.randomUUID(),
        now: () => "2026-12-11T12:00:00.000Z",
      }),
    );
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open(name, 999);
      request.onsuccess = () => {
        request.result.close();
        resolve();
      };
      request.onerror = () => reject(request.error);
    });
    let reusedRefused = false;
    try {
      await writer.inspect();
    } catch {
      reusedRefused = true;
    }
    writer.close();
    const older = new BrowserWritingRepository(name);
    let refused = false;
    try {
      await older.inspect();
    } catch {
      refused = true;
    }
    older.close();
    const modulePath = "/src/platform/browser/storage-diagnostic.ts";
    const {
      readStorageDiagnostic,
    }: typeof import("../../src/platform/browser/storage-diagnostic") =
      await import(modulePath);
    const diagnostic = await readStorageDiagnostic(name);
    const stored = diagnostic.stores.find((store) => store.name === "books")
      ?.values[0];
    await new Promise<void>((resolve) => {
      const request = indexedDB.deleteDatabase(name);
      request.onsuccess = () => resolve();
    });
    return { refused, reusedRefused, stored, saved };
  });
  expect(result.refused).toBe(true);
  expect(result.reusedRefused).toBe(true);
  expect(result.stored).toEqual({ id: "active", payload: result.saved });
});

test("diagnostic recovery reads a future database without upgrading or changing its records", async ({
  page,
}) => {
  await openBook(page);
  const result = await page.evaluate(async () => {
    const modulePath = "/src/platform/browser/storage-diagnostic.ts";
    const {
      readStorageDiagnostic,
      serializeStorageDiagnostic,
    }: typeof import("../../src/platform/browser/storage-diagnostic") =
      await import(modulePath);
    const name = `future-storage-${crypto.randomUUID()}`;
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(name, 999);
      request.onupgradeneeded = () =>
        request.result.createObjectStore("future", { keyPath: "id" });
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("future", "readwrite");
      tx.objectStore("future").put({
        id: "unknown",
        schemaVersion: 999,
        text: "Irreplaceable future prose",
        bytes: new Uint8Array([4, 8, 15]).buffer,
        picture: new Blob([new Uint8Array([16, 23, 42])], {
          type: "image/png",
        }),
        chapters: new Map([["one", "Future chapter"]]),
        tags: new Set(["preserved"]),
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    const before = await serializeStorageDiagnostic(
      await readStorageDiagnostic(name),
    );
    const after = await serializeStorageDiagnostic(
      await readStorageDiagnostic(name),
    );
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.deleteDatabase(name);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
    return { before: JSON.parse(before), unchanged: before === after };
  });
  expect(result.unchanged).toBe(true);
  expect(result.before.databaseVersion).toBe(999);
  expect(result.before.stores[0].values[0]).toEqual({
    id: "unknown",
    schemaVersion: 999,
    text: "Irreplaceable future prose",
    bytes: { type: "ArrayBuffer", bytes: [4, 8, 15] },
    picture: { type: "Blob", mimeType: "image/png", bytes: [16, 23, 42] },
    chapters: { type: "Map", entries: [["one", "Future chapter"]] },
    tags: { type: "Set", values: ["preserved"] },
  });
});

test("a newer database opens only recovery controls and downloads its original stored content", async ({
  page,
}) => {
  await openBook(page);
  await page.getByRole("button", { name: "Create book", exact: true }).click();
  const editor = page.getByRole("textbox", {
    name: "Chapter text",
    exact: true,
  });
  await editor.fill("Future storage still contains this manuscript.");
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.evaluate(async () => {
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open("the-novel-way-writing", 999);
      request.onsuccess = () => {
        request.result.close();
        resolve();
      };
      request.onerror = () => reject(request.error);
    });
  });
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Could not open your book" }),
  ).toBeVisible();
  await expect(editor).toHaveCount(0);
  const downloading = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download storage diagnostic", exact: true })
    .click();
  const file = await (await downloading).path();
  if (!file) throw new Error("Missing diagnostic download");
  const text = await readFile(file, "utf8");
  expect(JSON.parse(text).databaseVersion).toBe(999);
  expect(text).toContain("Future storage still contains this manuscript.");
});
