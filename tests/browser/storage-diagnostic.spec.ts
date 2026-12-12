import { test, expect } from "./fixtures";

test("diagnostic recovery reads a future database without upgrading or changing its records", async ({
  page,
}) => {
  await page.goto("/writing.html");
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
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    const before = serializeStorageDiagnostic(
      await readStorageDiagnostic(name),
    );
    const after = serializeStorageDiagnostic(await readStorageDiagnostic(name));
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
  });
});
