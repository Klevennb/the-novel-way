import { test, expect } from "./fixtures";
import {
  activate,
  addPicture,
  checkFullBackup,
  chooseTransfer,
  expectPicturesLoaded,
  exportTransfer,
  pictures,
  pngFile,
  prose,
  startBook,
  upload,
} from "./transfer-helpers";

test("a JSON transfer is exported, imported over the book and reattached without a network", async ({
  page,
  context,
}) => {
  await startBook(page);
  await expect(page.locator('script[src="/@vite/client"]')).toHaveCount(0);
  await context.setOffline(true);
  await addPicture(page, pngFile("harbour.png"), "Boats at anchor", "Low tide");
  await expect(page.getByRole("status")).toHaveText("Saved");
  const file = await exportTransfer(page);
  await prose(page).focus();
  await page.keyboard.press("Control+End");
  await page.keyboard.type(" Later words.");
  await expect(page.getByRole("status")).toHaveText("Saved");

  await chooseTransfer(page, file);
  await page
    .getByRole("dialog", { name: "Import book transfer" })
    .getByRole("button", { name: "Continue to replace" })
    .click();
  await checkFullBackup(page);
  await page
    .getByRole("dialog", { name: "Replace with the transferred book?" })
    .getByRole("button", { name: "Import transferred book" })
    .click();
  const figure = prose(page).locator("figure");
  await expect(figure.locator(".picture-omitted")).toContainText("harbour.png");
  await expect(figure.locator("figcaption")).toHaveText("Low tide");
  await expect(prose(page)).not.toContainText("Later words.");

  await activate(page, "Reattach picture file…");
  await page
    .getByLabel("Picture file (JPEG, PNG or WebP)")
    .setInputFiles(pngFile("harbour.png"));
  await upload(page)
    .getByRole("button", { name: "Add picture", exact: true })
    .click();
  await expectPicturesLoaded(page, 1);
  await expect(pictures(page)).toContainText("It is the same file");
  await expect(page.getByRole("status")).toHaveText("Saved");
  await context.setOffline(false);
  await page.reload();
  await expectPicturesLoaded(page, 1);
});
