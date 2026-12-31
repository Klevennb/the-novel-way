import { REMOVE_CHAPTER } from "./chapter-helpers";
import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";
import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { png } from "../unit/image-fixtures";

const prose = (page: Page) =>
  page.getByRole("textbox", { name: "Chapter text", exact: true });
const pictures = (page: Page) => page.getByRole("region", { name: "Pictures" });
const attachment = (page: Page) =>
  page.getByRole("region", { name: "Note attachment" });
const upload = (page: Page) => page.getByRole("dialog", { name: /picture/i });
/** Fields for the picture selected in the chapter, outside the upload dialog. */
const details = (page: Page) => page.locator("[data-picture-details]");

async function activate(page: Page, name: string) {
  await page.getByRole("button", { name, exact: true }).focus();
  await page.keyboard.press("Enter");
}
/** Block element names in editor order, e.g. ["P", "FIGURE"]. */
const blockOrder = (page: Page) =>
  prose(page).evaluate((element) =>
    [...element.children].map((child) =>
      child.classList.contains("picture-placeholder")
        ? "PLACEHOLDER"
        : child.tagName,
    ),
  );
/** Wait until every shown picture has decoded from local bytes. */
async function expectPicturesLoaded(page: Page, count: number) {
  const images = page.locator("#chapter-text figure img");
  await expect(images).toHaveCount(count);
  await expect
    .poll(() =>
      images.evaluateAll((items) =>
        items.every(
          (item) =>
            item instanceof HTMLImageElement &&
            item.complete &&
            item.naturalWidth > 0 &&
            item.src.startsWith("blob:"),
        ),
      ),
    )
    .toBe(true);
}
/** Encode a solid picture in the page's own canvas. */
async function canvasPicture(
  page: Page,
  type: "image/jpeg" | "image/webp",
  width: number,
  height: number,
) {
  const bytes = await page.evaluate(
    async (input) => {
      const canvas = new OffscreenCanvas(input.width, input.height);
      const drawing = canvas.getContext("2d");
      if (!drawing) throw new Error("No canvas");
      drawing.fillStyle = "#357a5c";
      drawing.fillRect(0, 0, input.width, input.height);
      const blob = await canvas.convertToBlob({ type: input.type });
      return [...new Uint8Array(await blob.arrayBuffer())];
    },
    { type, width, height },
  );
  return Buffer.from(bytes);
}
async function addPicture(
  page: Page,
  file: { name: string; mimeType: string; buffer: Buffer },
  alt: string,
  caption = "",
) {
  await activate(page, "Insert picture…");
  await expect(upload(page)).toBeVisible();
  await page.getByLabel("Picture file (JPEG, PNG or WebP)").setInputFiles(file);
  await upload(page)
    .getByLabel(/^Alt text/)
    .fill(alt);
  await upload(page)
    .getByLabel(/^Caption/)
    .fill(caption);
  await upload(page)
    .getByRole("button", { name: "Add picture", exact: true })
    .click();
  await expect(upload(page)).toBeHidden();
}
async function startBook(page: Page) {
  await openBook(page);
  await page.getByRole("button", { name: "Create book" }).click();
  await prose(page).focus();
  await page.keyboard.type("First paragraph.");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Second paragraph.");
  await expect(page.getByRole("status")).toHaveText("Saved");
}
const pngFile = (name = "lighthouse.png") => ({
  name,
  mimeType: "image/png",
  buffer: Buffer.from(png(400, 300)),
});

test("keyboard pictures: describe, caption, resize, move, annotate, undo and reopen", async ({
  page,
}) => {
  await startBook(page);
  await activate(page, "Insert picture…");
  await page
    .getByLabel("Picture file (JPEG, PNG or WebP)")
    .setInputFiles(pngFile());
  await upload(page)
    .getByRole("button", { name: "Add picture", exact: true })
    .click();
  await expect(upload(page)).toContainText("Add alt text, or mark");
  await upload(page)
    .getByLabel(/^Alt text/)
    .fill("A lighthouse on a cliff");
  await upload(page)
    .getByLabel(/^Caption/)
    .fill("The old light");
  await upload(page).getByLabel("Picture width").selectOption("full");
  await upload(page)
    .getByRole("button", { name: "Add picture", exact: true })
    .click();
  await expect(upload(page)).toBeHidden();
  await expectPicturesLoaded(page, 1);
  const figure = prose(page).locator("figure");
  await expect(figure.locator("img")).toHaveAttribute(
    "alt",
    "A lighthouse on a cliff",
  );
  await expect(figure).toHaveClass(/picture--full/);
  await expect(figure.locator("figcaption")).toHaveText("The old light");
  // The 400 × 300 picture keeps its aspect ratio at its display width.
  const box = await figure.locator("img").boundingBox();
  expect(Math.abs((box?.width ?? 0) / (box?.height ?? 1) - 4 / 3)).toBeLessThan(
    0.02,
  );
  await expect(page.getByRole("status")).toHaveText("Saved");
  await expect(page.getByText("7 words", { exact: true })).toBeVisible();
  expect(await blockOrder(page)).toEqual(["P", "P", "FIGURE"]);

  await activate(page, "Move up");
  await expect(pictures(page)).toContainText("Moved up.");
  expect(await blockOrder(page)).toEqual(["P", "FIGURE", "P"]);
  await prose(page).focus();
  await page.keyboard.press("Alt+ArrowDown");
  expect(await blockOrder(page)).toEqual(["P", "P", "FIGURE"]);
  await activate(page, "Move down");
  await expect(pictures(page)).toContainText("already at the edge");

  const altField = pictures(page).getByLabel("Alt text", { exact: true });
  const captionField = pictures(page).getByLabel("Caption (optional)");
  await captionField.fill("Old light");
  await expect(page.getByRole("status")).toHaveText("Unsaved");
  await captionField.press("Tab");
  await expect(figure.locator("figcaption")).toHaveText("Old light");
  await expect(page.getByText("6 words", { exact: true })).toBeVisible();
  await altField.fill(" ");
  await altField.press("Tab");
  await expect(pictures(page).getByRole("alert")).toContainText(
    "Alt text is required",
  );
  await expect(altField).toHaveValue("A lighthouse on a cliff");
  await details(page)
    .getByLabel("Decorative picture: no alt text is needed")
    .check();
  await expect(figure.locator("img")).toHaveAttribute("alt", "");
  await details(page).getByLabel("Picture width").selectOption("small");
  await expect(figure).toHaveClass(/picture--small/);
  await expect(page.getByRole("status")).toHaveText("Saved");

  await activate(page, "Insert picture placeholder");
  const description = pictures(page).getByLabel("Placeholder description");
  await expect(description).toBeFocused();
  await description.fill("Map of the bay");
  await description.press("Enter");
  await expect(prose(page).locator(".picture-placeholder")).toContainText(
    "Map of the bay",
  );
  // Placeholders are not manuscript words.
  await expect(page.getByText("6 words", { exact: true })).toBeVisible();
  await expect(page.getByRole("status")).toHaveText("Saved");

  const list = pictures(page).getByLabel("Pictures in this chapter");
  await list.selectOption({ label: "Picture 1: Old light" });
  await activate(page, "Add note to selected picture");
  await page
    .getByRole("textbox", { name: "Note text", exact: true })
    .fill("Why this light matters");
  await expect(attachment(page)).toContainText("Attached to a picture");
  await expect(page.getByRole("status")).toHaveText("Saved");

  await list.selectOption({ label: "Picture 1: Old light" });
  await activate(page, "Remove from chapter");
  await expect(prose(page).locator("figure")).toHaveCount(0);
  await expect(attachment(page)).toContainText("attached picture was removed");
  await expect(page.getByLabel("Chapter notes", { exact: true })).toContainText(
    "Untitled note — detached",
  );
  await expect(page.getByText("4 words", { exact: true })).toBeVisible();
  await prose(page).press("ControlOrMeta+z");
  await expect(attachment(page)).toContainText("Attached to a picture");
  await prose(page).press("ControlOrMeta+y");
  await expect(attachment(page)).toContainText("attached picture was removed");
  await prose(page).press("ControlOrMeta+z");
  await expect(attachment(page)).toContainText("Attached to a picture");
  await expectPicturesLoaded(page, 1);
  await expect(page.getByRole("status")).toHaveText("Saved");

  await page.reload();
  await expectPicturesLoaded(page, 1);
  await expect(prose(page).locator("figcaption")).toHaveText("Old light");
  await expect(prose(page).locator("figure")).toHaveClass(/picture--small/);
  await expect(prose(page).locator(".picture-placeholder")).toContainText(
    "Map of the bay",
  );
  await expect(
    page.getByRole("textbox", { name: "Note text", exact: true }),
  ).toHaveValue("Why this light matters");
  await activate(page, "Go to picture");
  await expect(prose(page).locator("figure")).toHaveClass(
    /ProseMirror-selectednode/,
  );
  await expect(
    details(page).getByLabel("Decorative picture: no alt text is needed"),
  ).toBeChecked();
});

test("filling a placeholder keeps its identity and replacement keeps notes", async ({
  page,
}) => {
  await startBook(page);
  await activate(page, "Insert picture placeholder");
  await pictures(page)
    .getByLabel("Placeholder description")
    .fill("Harbour photo");
  await pictures(page).getByLabel("Placeholder description").press("Tab");
  const blockId = await prose(page)
    .locator(".picture-placeholder")
    .getAttribute("data-block-id");
  await activate(page, "Add picture file…");
  await page.getByLabel("Picture file (JPEG, PNG or WebP)").setInputFiles({
    name: "harbour.jpg",
    mimeType: "image/jpeg",
    buffer: await canvasPicture(page, "image/jpeg", 300, 200),
  });
  await upload(page)
    .getByLabel(/^Alt text/)
    .fill("Boats in a harbour");
  await upload(page)
    .getByRole("button", { name: "Add picture", exact: true })
    .click();
  await expectPicturesLoaded(page, 1);
  await expect(prose(page).locator("figure")).toHaveAttribute(
    "data-block-id",
    blockId ?? "missing",
  );
  await expect(prose(page).locator(".picture-placeholder")).toHaveCount(0);
  await activate(page, "Add note to selected picture");
  await page
    .getByRole("textbox", { name: "Note text", exact: true })
    .fill("Swap for the summer photo");
  await activate(page, "Replace picture file…");
  await expect(upload(page).getByLabel(/^Alt text/)).toHaveValue(
    "Boats in a harbour",
  );
  await page.getByLabel("Picture file (JPEG, PNG or WebP)").setInputFiles({
    name: "summer.webp",
    mimeType: "image/webp",
    buffer: await canvasPicture(page, "image/webp", 200, 200),
  });
  await upload(page)
    .getByRole("button", { name: "Add picture", exact: true })
    .click();
  await expectPicturesLoaded(page, 1);
  await expect(attachment(page)).toContainText("Attached to a picture");
  await expect(prose(page).locator("figure")).toHaveAttribute(
    "data-block-id",
    blockId ?? "missing",
  );
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.reload();
  await expectPicturesLoaded(page, 1);
  const box = await prose(page).locator("figure img").boundingBox();
  expect(Math.abs((box?.width ?? 0) - (box?.height ?? 0))).toBeLessThan(2);
});

test("unsupported, damaged and storage-failed uploads leave the manuscript unchanged", async ({
  page,
}) => {
  await startBook(page);
  // A valid header with its image data cut away: every browser refuses it.
  const whole = Buffer.from(png(40, 30));
  const damaged = Buffer.concat([
    whole.subarray(0, 33),
    whole.subarray(whole.length - 12),
  ]);
  for (const [file, message] of [
    [
      {
        name: "photo.gif",
        mimeType: "image/gif",
        buffer: Buffer.from("GIF89a"),
      },
      "Choose a JPEG, PNG or WebP picture",
    ],
    [
      {
        name: "renamed.png",
        mimeType: "image/png",
        buffer: Buffer.from("<svg/>"),
      },
      "Choose a JPEG, PNG or WebP picture",
    ],
    [
      { name: "damaged.png", mimeType: "image/png", buffer: damaged },
      "could not be read",
    ],
  ] as const) {
    await activate(page, "Insert picture…");
    await page
      .getByLabel("Picture file (JPEG, PNG or WebP)")
      .setInputFiles(file);
    await upload(page)
      .getByLabel(/^Alt text/)
      .fill("Description");
    await upload(page)
      .getByRole("button", { name: "Add picture", exact: true })
      .click();
    await expect(upload(page).getByRole("alert")).toContainText(message);
    await upload(page)
      .getByRole("button", { name: "Cancel", exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: "Insert picture…", exact: true }),
    ).toBeFocused();
  }
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add = function (
      ...args: Parameters<IDBObjectStore["add"]>
    ) {
      if (this.name === "assets") {
        IDBObjectStore.prototype.add = original;
        throw new DOMException("No storage space", "QuotaExceededError");
      }
      return original.apply(this, args);
    };
  });
  await activate(page, "Insert picture…");
  await page
    .getByLabel("Picture file (JPEG, PNG or WebP)")
    .setInputFiles(pngFile());
  await upload(page)
    .getByLabel(/^Alt text/)
    .fill("Kept after a retry");
  await upload(page)
    .getByRole("button", { name: "Add picture", exact: true })
    .click();
  await expect(upload(page).getByRole("alert")).toContainText(
    "Not enough browser storage",
  );
  await expect(prose(page).locator("figure")).toHaveCount(0);
  await expect(page.getByRole("status")).toHaveText("Saved");
  // The entered description survives the failure; retrying succeeds.
  await expect(upload(page).getByLabel(/^Alt text/)).toHaveValue(
    "Kept after a retry",
  );
  await upload(page)
    .getByRole("button", { name: "Add picture", exact: true })
    .click();
  await expectPicturesLoaded(page, 1);
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.reload();
  await expect(prose(page)).toContainText("First paragraph.Second paragraph.");
  await expectPicturesLoaded(page, 1);
});

test("saving refuses a picture whose file is not stored, and stored pictures are immutable", async ({
  page,
}) => {
  await openBook(page);
  const result = await page.evaluate(
    async (bytes) => {
      const bookPath = "/src/features/book/writing-book.ts";
      const repositoryPath = "/src/platform/browser/writing-repository.ts";
      const libraryPath = "/src/platform/browser/picture-library.ts";
      const backupPath = "/src/platform/browser/backup-repository.ts";
      const {
        createWritingBook,
        editWritingDocument,
      }: typeof import("../../src/features/book/writing-book") = await import(
        bookPath
      );
      const {
        BrowserWritingRepository,
      }: typeof import("../../src/platform/browser/writing-repository") =
        await import(repositoryPath);
      const {
        BrowserPictureLibrary,
      }: typeof import("../../src/platform/browser/picture-library") =
        await import(libraryPath);
      const {
        BrowserBackupRepository,
      }: typeof import("../../src/platform/browser/backup-repository") =
        await import(backupPath);
      const name = `picture-refs-${crypto.randomUUID()}`;
      const ports = {
        id: () => crypto.randomUUID(),
        now: () => "2026-12-09T12:00:00.000Z",
      };
      const repository = new BrowserWritingRepository(name);
      const library = new BrowserPictureLibrary(name);
      const book = createWritingBook("UTC", ports);
      await repository.create(book);
      const withPicture = (assetId: string) => {
        const document = structuredClone(book.chapter?.document);
        if (!document) throw new Error("No chapter");
        document.blocks.push({
          id: "pic",
          kind: "picture",
          assetId,
          caption: "",
          alt: "Stored",
          decorative: false,
          width: "medium",
        });
        return editWritingDocument(book, document, ports);
      };
      const outcomes: string[] = [];
      try {
        await repository.save(0, withPicture(crypto.randomUUID()));
        outcomes.push("saved a missing picture");
      } catch (error) {
        outcomes.push(error instanceof Error ? error.message : "failed");
      }
      const asset = await library.add(
        new Blob([new Uint8Array(bytes)], { type: "image/png" }),
        "stored.png",
      );
      const saved = await repository.save(0, withPicture(asset.id));
      outcomes.push(`revision ${saved.revision}`);
      const shown = await library.display(asset.id);
      outcomes.push(`${shown?.width}x${shown?.height}`);
      outcomes.push(String(await library.display(crypto.randomUUID())));
      const backup = new BrowserBackupRepository(name);
      const snapshot = await backup.snapshot();
      const [stored] = snapshot?.assets ?? [];
      if (!snapshot || !stored) throw new Error("Backup lacks the picture");
      const altered = {
        ...stored,
        metadata: { ...stored.metadata, sha256: "0".repeat(64) },
      };
      try {
        await backup.stage({ ...snapshot, assets: [altered] });
        outcomes.push("staged altered bytes");
      } catch (error) {
        outcomes.push(error instanceof Error ? error.message : "failed");
      }
      library.dispose();
      repository.close();
      backup.close();
      return outcomes;
    },
    [...png(40, 30)],
  );
  expect(result[0]).toMatch(/picture file is missing/);
  expect(result.slice(1, 4)).toEqual(["revision 1", "40x30", "undefined"]);
  expect(result[4]).toMatch(/hash or dimensions/);
});

test("a full backup carries pictures, picture notes and trashed pictures to another browser", async ({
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
  await page.getByText("Organize chapters", { exact: true }).click();
  await page.getByLabel("New chapter title").fill("Cut scene");
  await page
    .getByRole("button", { name: "Create chapter", exact: true })
    .click();
  await page.getByLabel("Current chapter").selectOption({ label: "Cut scene" });
  await addPicture(
    page,
    {
      name: "cut.jpg",
      mimeType: "image/jpeg",
      buffer: await canvasPicture(page, "image/jpeg", 120, 80),
    },
    "A discarded harbour",
  );
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.getByRole("button", { name: REMOVE_CHAPTER }).click();
  await expect(page.getByRole("status")).toHaveText("Saved");
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download full backup" }).click();
  const path = await (await downloading).path();
  if (!path) throw new Error("Backup download is missing");
  const file = {
    name: "book.novelway",
    mimeType: "application/zip",
    buffer: await readFile(path),
  };
  const other =
    await playwright[
      browserName === "chromium" ? "firefox" : "chromium"
    ].launch();
  const fresh = await other.newContext();
  try {
    const target = await fresh.newPage();
    await openBook(target);
    await target.getByLabel("Choose full backup").setInputFiles(file);
    await expect(target.getByRole("dialog")).toContainText("2 pictures");
    await target
      .getByRole("button", { name: "Restore this backup", exact: true })
      .click();
    await expectPicturesLoaded(target, 1);
    await expect(prose(target).locator("figcaption")).toHaveText(
      "The old light",
    );
    await expect(
      target.getByRole("textbox", { name: "Note text", exact: true }),
    ).toHaveValue("Portable picture note");
    await expect(attachment(target)).toContainText("Attached to a picture");
    await target.getByText("Organize chapters", { exact: true }).click();
    await target
      .getByRole("button", { name: "Restore Cut scene", exact: true })
      .click();
    await target
      .getByLabel("Current chapter")
      .selectOption({ label: "Cut scene" });
    await expectPicturesLoaded(target, 1);
    await expect(prose(target).locator("img")).toHaveAttribute(
      "alt",
      "A discarded harbour",
    );
  } finally {
    await fresh.close();
    await other.close();
  }
});
