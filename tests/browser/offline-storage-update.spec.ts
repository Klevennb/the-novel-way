import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";
import { offlineServer } from "./offline-server";

test("a book with a saved footnote accepts a waiting update", async ({
  page,
}) => {
  const server = await offlineServer();
  try {
    await openBook(page, "writing", server.url);
    const status = page.locator("#offline-message");
    await expect(status).toContainText("Ready to reopen offline");
    await page.getByRole("button", { name: "Create book" }).click();
    const editor = page.getByLabel("Chapter text", { exact: true });
    await editor.fill("The tide returned.");
    await editor.press("End");
    await page.locator("#footnote-button").click();
    await page.getByLabel("Footnote text", { exact: true }).fill("Tide tables");
    await page.getByRole("button", { name: "Save footnote" }).click();
    await expect(page.getByRole("status")).toHaveText("Saved");
    server.state.update = true;
    await page.evaluate(async () => {
      await (await navigator.serviceWorker.getRegistration())?.update();
    });
    await expect(status).toContainText("An update is ready");
    await expect(editor).toContainText("The tide returned.");
    await expect(editor.locator(".footnote-marker")).toHaveAttribute(
      "title",
      "Tide tables",
    );
  } finally {
    await server.close();
  }
});

for (const contract of [
  {
    name: "future word count",
    store: "books",
    field: "countVersion",
    version: 999,
  },
  { name: "future document", store: "books", field: "document", version: 999 },
  { name: "invalid document", store: "books", field: "document", version: 0 },
  { name: "future library", store: "library", field: "version", version: 999 },
  { name: "invalid library", store: "library", field: "version", version: 0 },
] as const) {
  test(`an update refuses the ${contract.name} contract and preserves the installed cache and stored bytes`, async ({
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
      const raw = await page.evaluate(async (contract) => {
        const request = indexedDB.open("the-novel-way-writing");
        const db = await new Promise<IDBDatabase>((resolve, reject) => {
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
        try {
          return await new Promise<string>((resolve, reject) => {
            const tx = db.transaction(contract.store, "readwrite");
            // This fixture has a single entry and a single saved dataset.
            const store = tx.objectStore(contract.store);
            const first = store.openCursor();
            let snapshot = "";
            first.onsuccess = () => {
              const cursor = first.result;
              if (!cursor) return tx.abort();
              const row = cursor.value;
              if (contract.store === "library")
                row.payload.version = contract.version;
              else if (contract.field === "countVersion")
                row.payload.book.countVersion = contract.version;
              else row.payload.book.chapter.document.version = contract.version;
              snapshot = JSON.stringify(row);
              cursor.update(row);
            };
            tx.oncomplete = () => resolve(snapshot);
            tx.onabort = () => reject(tx.error);
          });
        } finally {
          db.close();
        }
      }, contract);
      server.state.update = true;
      await page.evaluate(async () => {
        await (await navigator.serviceWorker.getRegistration())?.update();
      });
      await expect(page.locator("#offline-message")).toContainText(
        "update could not be installed safely",
      );
      const retained = await page.evaluate(async (table) => {
        const request = indexedDB.open("the-novel-way-writing");
        const db = await new Promise<IDBDatabase>((resolve, reject) => {
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
        let rows: unknown[];
        try {
          rows = await new Promise<unknown[]>((resolve, reject) => {
            const get = db.transaction(table).objectStore(table).getAll();
            get.onsuccess = () => resolve(get.result);
            get.onerror = () => reject(get.error);
          });
        } finally {
          db.close();
        }
        const registration = await navigator.serviceWorker.getRegistration();
        return {
          raw: JSON.stringify(rows[0]),
          caches: await caches.keys(),
          waiting: !!registration?.waiting,
        };
      }, contract.store);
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
}
