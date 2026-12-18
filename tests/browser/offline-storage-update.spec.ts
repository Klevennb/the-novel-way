import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";
import { offlineServer } from "./offline-server";

test("an update refuses future book contracts and preserves the installed cache and stored bytes", async ({
  page,
}) => {
  const server = await offlineServer();
  try {
    await openBook(page, "writing", server.url);
    await expect(page.locator("#offline-message")).toContainText(
      "Ready to reopen offline",
    );
    await page
      .getByRole("button", { name: "Create book", exact: true })
      .click();
    const editor = page.getByRole("textbox", {
      name: "Chapter text",
      exact: true,
    });
    await editor.fill("Preserved through an incompatible cache update.");
    await expect(page.getByRole("status")).toHaveText("Saved");
    const initialCache = await page.evaluate(async () =>
      (await caches.keys()).find((name) =>
        name.startsWith("novel-way-assets-"),
      ),
    );
    const raw = await page.evaluate(async () => {
      const request = indexedDB.open("the-novel-way-writing");
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      try {
        return await new Promise<string>((resolve, reject) => {
          const tx = db.transaction(["books", "heads"], "readwrite");
          const head = tx.objectStore("heads").get("active");
          let snapshot = "";
          head.onsuccess = () => {
            const book = tx.objectStore("books").get(head.result.datasetId);
            book.onsuccess = () => {
              book.result.payload.book.countVersion = 999;
              snapshot = JSON.stringify(book.result);
              tx.objectStore("books").put(book.result);
            };
          };
          tx.oncomplete = () => resolve(snapshot);
          tx.onabort = () => reject(tx.error);
        });
      } finally {
        db.close();
      }
    });
    server.state.update = true;
    await page.evaluate(async () => {
      await (await navigator.serviceWorker.getRegistration())?.update();
    });
    await expect(page.locator("#offline-message")).toContainText(
      "update could not be installed safely",
    );
    const retained = await page.evaluate(async () => {
      const request = indexedDB.open("the-novel-way-writing");
      const db = await new Promise<IDBDatabase>((resolve) => {
        request.onsuccess = () => resolve(request.result);
      });
      const rows = await new Promise<unknown[]>((resolve) => {
        const get = db.transaction("books").objectStore("books").getAll();
        get.onsuccess = () => resolve(get.result);
      });
      db.close();
      const registration = await navigator.serviceWorker.getRegistration();
      return {
        raw: JSON.stringify(rows[0]),
        caches: await caches.keys(),
        waiting: !!registration?.waiting,
      };
    });
    expect(retained.raw).toBe(raw);
    expect(retained.caches).toContain(initialCache);
    expect(retained.waiting).toBe(false);
    await expect(editor).toHaveText(
      "Preserved through an incompatible cache update.",
    );
  } finally {
    await server.close();
  }
});
