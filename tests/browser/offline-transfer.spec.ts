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

test("the prepared bookshelf imports a separate JSON copy offline", async ({
  page,
  context,
}) => {
  await startBook(page);
  const file = await exportTransfer(page);
  await page.goto("/");
  await expect(page.locator('script[src="/@vite/client"]')).toHaveCount(0);
  await context.setOffline(true);
  await page.getByRole("button", { name: "Import novel" }).click();
  await page.locator("#import-dialog input").setInputFiles(file);
  await page.getByText("Import as a separate copy").click();
  await expect(page.locator("#shelf strong")).toHaveCount(2);
  await expect(
    page.getByRole("link", { name: /^My book \(imported copy\)/ }),
  ).toBeVisible();
});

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
  await expect(
    page.getByRole("complementary", { name: "Book transfer" }),
  ).toContainText("Imported");

  await activate(page, "Reattach picture file…");
  await expect(upload(page).getByLabel(/^Alt text/)).toHaveValue(
    "Boats at anchor",
  );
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
