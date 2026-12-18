import { test, expect } from "./fixtures";
import { readFile } from "node:fs/promises";

test(
  "saved prose survives shutting down and restarting the browser with its profile",
  { tag: "@smoke" },
  async ({ playwright, browserName }, testInfo) => {
    const engine = playwright[browserName];
    const profile = testInfo.outputPath("writing-profile");
    const context = await engine.launchPersistentContext(profile, {
      headless: true,
    });
    try {
      const page = await context.newPage();
      await page.goto("http://127.0.0.1:4173/writing.html");
      await page.getByRole("button", { name: "Create book" }).click();
      await page
        .getByRole("textbox", { name: "Chapter text" })
        .fill("Preserved through a browser restart.");
      await expect(page.getByRole("status")).toHaveText("Saved");
    } finally {
      await context.close();
    }
    const reopened = await engine.launchPersistentContext(profile, {
      headless: true,
    });
    try {
      const page = await reopened.newPage();
      await page.goto("http://127.0.0.1:4173/writing.html");
      await expect(
        page.getByRole("textbox", { name: "Chapter text" }),
      ).toHaveText("Preserved through a browser restart.");
      await expect(page.getByRole("status")).toHaveText("Saved");
    } finally {
      await reopened.close();
    }
  },
);

test(
  "creates a book, saves Unicode prose, and reopens in a new browser context",
  { tag: "@smoke" },
  async ({ page, browser }) => {
    await page.goto("/writing.html");
    await page.getByRole("button", { name: "Create book" }).click();
    const editor = page.getByRole("textbox", { name: "Chapter text" });
    await expect(editor).toHaveText("");
    await editor.fill("Don't stop — café 世界 2026 😀\nA second paragraph.");
    await expect(page.getByRole("status")).toHaveText("Saved");
    await expect(page.getByText("8 words", { exact: true })).toBeVisible();
    // A fresh context cannot share IndexedDB through storageState. Capture the
    // browser's IndexedDB snapshot and restore it to verify restart continuity.
    const state = await page.context().storageState({ indexedDB: true });
    const reopened = await browser.newContext({ storageState: state });
    const next = await reopened.newPage();
    await next.goto("http://127.0.0.1:4173/writing.html");
    await expect(
      next.getByRole("textbox", { name: "Chapter text" }),
    ).toHaveText("Don't stop — café 世界 2026 😀\nA second paragraph.", {
      useInnerText: true,
    });
    await expect(next.getByRole("status")).toHaveText("Saved");
    await reopened.close();
  },
);

test(
  "failed saves retain the latest prose for recovery download and retry",
  { tag: "@smoke" },
  async ({ page }) => {
    await page.goto("/writing.html");
    await page.getByRole("button", { name: "Create book" }).click();
    await page.evaluate(() => {
      const original = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (
        ...args: Parameters<IDBObjectStore["put"]>
      ) {
        if (this.name === "books") {
          IDBObjectStore.prototype.put = original;
          throw new DOMException(
            "Injected storage failure",
            "QuotaExceededError",
          );
        }
        return original.apply(this, args);
      };
    });
    const editor = page.getByRole("textbox", { name: "Chapter text" });
    await editor.fill("Keep this writing");
    await expect(page.getByRole("status")).toHaveText("Save failed");
    await editor.fill("Keep this latest writing");
    const downloading = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download recovery copy" }).click();
    const path = await (await downloading).path();
    if (!path) throw new Error("Recovery download is missing");
    expect(JSON.parse(await readFile(path, "utf8"))).toMatchObject({
      book: {
        chapter: {
          document: {
            blocks: [{ runs: [{ text: "Keep this latest writing" }] }],
          },
        },
      },
    });
    await page.getByRole("button", { name: "Retry save" }).click();
    await expect(page.getByRole("status")).toHaveText("Saved");
    await page.reload();
    await expect(editor).toHaveText("Keep this latest writing");
  },
);

test("an unsupported stored document remains recoverable without replacement", async ({
  page,
}) => {
  await page.goto("/writing.html");
  await page.getByRole("button", { name: "Create book" }).click();
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.evaluate(async () => {
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open("the-novel-way-writing");
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const transaction = db.transaction("books", "readwrite");
        const store = transaction.objectStore("books");
        const record = store.get("active");
        record.onsuccess = () => {
          const value = record.result;
          value.payload.book.chapter.document = {
            version: 99,
            blocks: [{ kind: "future", text: "Irreplaceable text" }],
          };
          store.put(value);
        };
        transaction.oncomplete = () => {
          db.close();
          resolve();
        };
        transaction.onerror = () => {
          db.close();
          reject(transaction.error);
        };
      };
    });
  });
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Your stored book needs recovery" }),
  ).toBeVisible();
  await expect(page.getByRole("textbox")).toHaveCount(0);
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download recovery copy" }).click();
  const path = await (await downloading).path();
  if (!path) throw new Error("Recovery download is missing");
  expect(JSON.parse(await readFile(path, "utf8"))).toMatchObject({
    book: {
      chapter: {
        document: { version: 99, blocks: [{ text: "Irreplaceable text" }] },
      },
    },
  });
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Your stored book needs recovery" }),
  ).toBeVisible();
});
