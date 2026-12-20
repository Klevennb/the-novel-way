import { test, expect } from "./fixtures";
import type { Page } from "@playwright/test";
import {
  startBook,
  activate,
  addPicture,
  prose,
  pngFile,
  exportTransfer,
  attachment,
  expectPicturesLoaded,
  type ChosenFile,
} from "./transfer-helpers";

async function preview(page: Page, file: ChosenFile) {
  await page.goto("http://127.0.0.1:4173/");
  await page.getByRole("button", { name: "Import novel" }).click();
  await page.locator("#import-dialog input").setInputFiles(file);
  return page.getByRole("dialog");
}

async function assetBytes(page: Page) {
  return page.evaluate(async () => {
    const path = "/src/platform/browser/writing-database.ts";
    const {
      WritingDatabase,
      WRITING_DATABASE_NAME,
    }: typeof import("../../src/platform/browser/writing-database") =
      await import(path);
    const db = new WritingDatabase(WRITING_DATABASE_NAME);
    try {
      return (await db.assets.toArray()).map((row) => [
        Array.from(new Uint8Array(row.original)),
        Array.from(new Uint8Array(row.display)),
      ]);
    } finally {
      db.close();
    }
  });
}

test("JSON copies preserve formatted Unicode and picture notes without borrowing local files", async ({
  page,
  browser,
}) => {
  await startBook(page);
  await prose(page).fill("Café 星");
  await prose(page).press("ControlOrMeta+a");
  await activate(page, "Bold");
  await prose(page).press("End");
  await addPicture(page, pngFile(), "Coastal light", "夕暮れ");
  await activate(page, "Add note to selected picture");
  await page
    .getByRole("textbox", { name: "Note text", exact: true })
    .fill("Keep the light");
  await expect(page.getByRole("status")).toHaveText("Saved");
  const blockId = await prose(page)
    .locator("figure")
    .getAttribute("data-block-id");
  const source = page.url();
  const file = await exportTransfer(page);
  const bytes = await assetBytes(page);
  const fresh = await browser.newPage();
  try {
    for (const target of [fresh, page]) {
      const dialog = await preview(target, file);
      await expect(dialog).toContainText("Picture files omitted: 1");
      await expect(dialog).toContainText("Coastal light");
      await expect(dialog).toContainText("夕暮れ");
      if (target === page)
        await expect(dialog.getByText("Open existing novel")).toHaveAttribute(
          "href",
          new URL(source).pathname + new URL(source).search,
        );
      await dialog
        .getByRole("button", {
          name: target === page ? "Import as a separate copy" : "Add novel",
        })
        .click();
      await target
        .locator("#shelf strong")
        .filter({ hasText: target === page ? /imported copy/ : /My book/ })
        .click();
      await expect(prose(target).locator("strong")).toContainText("Café 星");
      const figure = prose(target).locator("figure");
      await expect(figure).toHaveAttribute(
        "data-block-id",
        blockId ?? "missing",
      );
      await expect(figure.locator(".picture-omitted")).toContainText(
        "lighthouse.png",
      );
      await expect(figure.locator("img")).toBeHidden();
      await expect(figure.locator("img")).not.toHaveAttribute("src", /.+/);
      await expect(attachment(target)).toContainText("Attached to a picture");
      await expect(
        target.getByRole("textbox", { name: "Note text", exact: true }),
      ).toHaveValue("Keep the light");
      expect(await assetBytes(target)).toEqual(target === page ? bytes : []);
    }
    await page.goto(source);
    await expectPicturesLoaded(page, 1);
  } finally {
    await fresh.close();
  }
});

test("truncated, future and failed JSON additions leave the existing entry intact", async ({
  page,
}) => {
  await startBook(page);
  const source = page.url();
  const file = await exportTransfer(page);
  const future = file.buffer
    .toString()
    .replace(/"formatVersion":\s*\d+/, '"formatVersion": 999');
  for (const buffer of [file.buffer.subarray(0, 30), Buffer.from(future)]) {
    const dialog = await preview(page, { ...file, buffer });
    await expect(dialog).toContainText("Could not preview");
  }
  const dialog = await preview(page, file);
  await expect(dialog.getByText("Import as a separate copy")).toBeVisible();
  await page.evaluate(() => {
    const add = IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add = function (value, key) {
      if (this.name === "heads")
        throw new DOMException("Full", "QuotaExceededError");
      return add.call(this, value, key);
    };
  });
  await dialog.getByText("Import as a separate copy").click();
  await expect(dialog).toContainText("Could not add");
  await page.reload();
  await expect(page.locator("#shelf strong")).toHaveCount(1);
  await page.goto(source);
  await expect(prose(page)).toContainText("First paragraph.");
});
