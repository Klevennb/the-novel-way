import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";
import {
  activate,
  addPicture,
  attachment,
  checkFullBackup,
  chooseTransfer,
  expectPicturesLoaded,
  exportTransfer,
  openMoreDownloads,
  pictures,
  pngFile,
  prose,
  replacement,
  startBook,
  storedAssets,
  storedBook,
  transfer,
  upload,
} from "./transfer-helpers";

test("a JSON transfer carries a book to the other browser without picture files", async ({
  page,
  playwright,
  browserName,
}) => {
  await startBook(page);
  await addPicture(page, pngFile(), "A lighthouse on a cliff", "The old light");
  await activate(page, "Add note to selected picture");
  await page
    .getByRole("textbox", { name: "Note text", exact: true })
    .fill("Portable picture note");
  await expect(page.getByRole("status")).toHaveText("Saved");
  const blockId = await prose(page)
    .locator("figure")
    .getAttribute("data-block-id");
  const sourceAssets = await storedAssets(page);
  const source = await storedBook(page);
  const file = await exportTransfer(page);
  await expect(transfer(page)).toContainText("1 picture file is not included");
  const text = file.buffer.toString("utf8");
  expect(text).toContain('"mediaPolicy": "omitted"');
  expect(text).not.toMatch(/assetId|data:image|base64|blob:/);
  // Exporting leaves the source pictures exactly as stored and shown.
  expect(await storedAssets(page)).toEqual(sourceAssets);
  await expectPicturesLoaded(page, 1);

  const other =
    await playwright[
      browserName === "chromium" ? "firefox" : "chromium"
    ].launch();
  const fresh = await other.newContext();
  try {
    const target = await fresh.newPage();
    await openBook(target);
    await openMoreDownloads(target);
    await expect(transfer(target)).toContainText("Pictures not included");
    await expect(
      transfer(target).getByRole("button", { name: /Export JSON/ }),
    ).toBeHidden();
    await chooseTransfer(target, file);
    const dialog = target.getByRole("dialog", { name: "Import book transfer" });
    await expect(dialog).toContainText(
      "“My book” · 1 chapter · 1 picture not included",
    );
    await dialog.getByRole("button", { name: "Import book" }).click();
    await expect(prose(target)).toContainText("Second paragraph.");
    const figure = prose(target).locator("figure");
    await expect(figure).toHaveAttribute("data-block-id", blockId ?? "?");
    await expect(figure.locator(".picture-omitted")).toContainText(
      "not included in the book transfer (lighthouse.png, 400×300)",
    );
    await expect(figure.locator(".picture-missing")).toBeHidden();
    await expect(figure.locator("img")).toBeHidden();
    await expect(figure.locator("figcaption")).toHaveText("The old light");
    await expect(
      transfer(target).getByRole("list", { name: "Pictures to reattach" }),
    ).toHaveText("Chapter 1: 1 picture to reattach from the Pictures panel");
    await expect(
      target.getByRole("textbox", { name: "Note text", exact: true }),
    ).toHaveValue("Portable picture note");
    await expect(attachment(target)).toContainText("Attached to a picture");
    await expect(pictures(target).getByRole("combobox").first()).toContainText(
      "(file not included)",
    );
    // History arrives as history: no new activity, no stored pictures.
    const imported = await storedBook(target);
    expect(imported?.book.activity).toEqual(source?.book.activity);
    expect(await storedAssets(target)).toEqual([]);

    await activate(target, "Reattach picture file…");
    await expect(upload(target).getByLabel(/^Alt text/)).toHaveValue(
      "A lighthouse on a cliff",
    );
    await target
      .getByLabel("Picture file (JPEG, PNG or WebP)")
      .setInputFiles(pngFile());
    await upload(target)
      .getByRole("button", { name: "Add picture", exact: true })
      .click();
    await expectPicturesLoaded(target, 1);
    await expect(pictures(target)).toContainText("It is the same file");
    await expect(figure).toHaveAttribute("data-block-id", blockId ?? "?");
    await expect(figure.locator(".picture-omitted")).toBeHidden();
    await expect(attachment(target)).toContainText("Attached to a picture");
    await expect(target.getByRole("status")).toHaveText("Saved");
    await target.reload();
    await expectPicturesLoaded(target, 1);

    // Re-exporting omits the reattached file again, without references.
    const again = JSON.parse((await exportTransfer(target)).buffer.toString());
    const picture = again.active.book.chapter.document.blocks.find(
      (block: { id: string }) => block.id === blockId,
    );
    expect(picture).toMatchObject({
      caption: "The old light",
      omitted: { name: "lighthouse.png", width: 400, height: 300 },
    });
    expect(picture).not.toHaveProperty("assetId");
  } finally {
    await fresh.close();
    await other.close();
  }
});

test("importing over a book needs a checked full backup and keeps the prior book", async ({
  page,
}) => {
  await startBook(page);
  const earlier = await exportTransfer(page);
  await prose(page).fill("Later words that must survive.");
  await expect(page.getByRole("status")).toHaveText("Saved");

  // Damaged or foreign files are refused before anything changes.
  const region = transfer(page);
  await chooseTransfer(page, {
    ...earlier,
    buffer: earlier.buffer.subarray(0, 100),
  });
  await expect(region.getByRole("alert")).toContainText(
    "incomplete or damaged",
  );
  await chooseTransfer(page, {
    name: "book.novelway",
    mimeType: "application/zip",
    buffer: Buffer.from([0x50, 0x4b, 0x03, 0x04, 0xff, 0xfe]),
  });
  await expect(region.getByRole("alert")).toContainText("UTF-8");
  await expect(prose(page)).toHaveText("Later words that must survive.");

  // Nothing named in the file is ever fetched.
  const outside: string[] = [];
  page.on("request", (request) => {
    if (!request.url().startsWith("http://127.0.0.1:4173"))
      outside.push(request.url());
  });
  const lure = JSON.parse(earlier.buffer.toString());
  lure.active.book.title = "https://example.invalid/track.png";
  await chooseTransfer(page, {
    ...earlier,
    buffer: Buffer.from(JSON.stringify(lure)),
  });
  const dialog = page.getByRole("dialog", { name: "Import book transfer" });
  await expect(dialog).toContainText("Importing replaces the current book");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  expect(outside).toEqual([]);

  await chooseTransfer(page, earlier);
  await dialog.getByRole("button", { name: "Continue to replace" }).click();
  await expect(replacement(page)).toContainText("Ready to import “My book”");
  await checkFullBackup(page);
  const confirm = page.getByRole("dialog", {
    name: "Replace with the transferred book?",
  });
  await expect(confirm).toContainText("0 pictures not included");
  await confirm.getByRole("button", { name: "Keep current book" }).click();
  await expect(replacement(page)).toContainText(
    "Importing the transfer was canceled",
  );
  await expect(prose(page)).toHaveText("Later words that must survive.");

  await chooseTransfer(page, earlier);
  await dialog.getByRole("button", { name: "Continue to replace" }).click();
  await checkFullBackup(page);
  await confirm
    .getByRole("button", { name: "Import transferred book" })
    .click();
  await expect(replacement(page)).toContainText("Imported “My book”");
  await expect(transfer(page)).toContainText("It had no pictures to reattach");
  await expect(prose(page)).toHaveText("First paragraph.Second paragraph.");
  await expect(
    page.getByRole("button", { name: /^Restore whole book: My book/ }).first(),
  ).toBeVisible();
  await page.reload();
  await expect(prose(page)).toHaveText("First paragraph.Second paragraph.");
});

test("a JSON transfer never satisfies the full backup check", async ({
  page,
}) => {
  await startBook(page);
  const file = await exportTransfer(page);
  await replacement(page)
    .getByLabel("Choose the downloaded backup to check")
    .setInputFiles(file);
  await expect(replacement(page).locator("#replacement-error")).toContainText(
    "current book is unchanged",
  );
  await expect(replacement(page).getByText("New book setup")).toBeHidden();
});
