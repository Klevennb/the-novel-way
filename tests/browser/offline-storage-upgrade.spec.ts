import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";

test("a preserved older book can be upgraded offline with its original safety copy retained", async ({
  page,
  context,
}) => {
  await openBook(page);
  await expect(page.locator("#offline-message")).toContainText(
    "Ready to reopen offline",
  );
  await page.getByRole("button", { name: "Create book", exact: true }).click();
  const editor = page.getByRole("textbox", {
    name: "Chapter text",
    exact: true,
  });
  await editor.fill("An older manuscript upgraded without a connection.");
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.evaluate(async () => {
    const request = indexedDB.open("the-novel-way-writing");
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(["books", "heads"], "readwrite");
        const head = tx.objectStore("heads").get("active");
        head.onsuccess = () => {
          const row = tx.objectStore("books").get(head.result.datasetId);
          row.onsuccess = () => {
            row.result.payload.book.schemaVersion = 11;
            tx.objectStore("books").put(row.result);
          };
        };
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error);
      });
    } finally {
      db.close();
    }
  });
  await context.setOffline(true);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Upgrade your stored book" }),
  ).toBeVisible();
  await expect(editor).toHaveCount(0);
  await page
    .getByRole("button", { name: "Upgrade saved book", exact: true })
    .click();
  await expect(editor).toHaveText(
    "An older manuscript upgraded without a connection.",
  );
  await expect(editor).toBeEditable();
  await expect(page.locator("#restore-points")).toContainText(
    "Saved before a storage update",
  );
  const preserved = await page.evaluate(async () => {
    const request = indexedDB.open("the-novel-way-writing");
    const db = await new Promise<IDBDatabase>((resolve) => {
      request.onsuccess = () => resolve(request.result);
    });
    try {
      return await new Promise<boolean>((resolve) => {
        const get = db.transaction("recovery").objectStore("recovery").getAll();
        get.onsuccess = () =>
          resolve(
            get.result.some(
              (row) =>
                row.payload.reason === "pre-migration" &&
                row.payload.saved.book.schemaVersion === 11,
            ),
          );
      });
    } finally {
      db.close();
    }
  });
  expect(preserved).toBe(true);
});
