import { openBook } from "./book-navigation";
import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { expect } from "./fixtures";
import { png } from "../unit/image-fixtures";

export const prose = (page: Page) =>
  page.getByRole("textbox", { name: "Chapter text", exact: true });
export const pictures = (page: Page) =>
  page.getByRole("region", { name: "Pictures", exact: true });
export const attachment = (page: Page) =>
  page.getByRole("region", { name: "Note attachment" });
export const upload = (page: Page) =>
  page.getByRole("dialog", { name: /picture/i });
export const transfer = (page: Page) =>
  page.getByRole("region", { name: "Book transfer" });
export const replacement = (page: Page) =>
  page.getByRole("region", { name: "Transfer backup check" });

/** Open the collapsed More download options area below Back up this book. */
export async function openMoreDownloads(page: Page) {
  const area = page.locator("#more-downloads");
  if (await area.evaluate((details) => (details as HTMLDetailsElement).open))
    return;
  await area.getByText("More download options", { exact: true }).click();
  await expect(area).toHaveAttribute("open", "");
}

export interface ChosenFile {
  name: string;
  mimeType: string;
  buffer: Buffer;
}
export const pngFile = (name = "lighthouse.png"): ChosenFile => ({
  name,
  mimeType: "image/png",
  buffer: Buffer.from(png(400, 300)),
});

export async function activate(page: Page, name: string | RegExp) {
  await page.getByRole("button", { name, exact: true }).focus();
  await page.keyboard.press("Enter");
}

/** Wait until every shown picture has decoded from local bytes. */
export async function expectPicturesLoaded(page: Page, count: number) {
  const images = page.locator("#chapter-text figure img:visible");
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

export async function startBook(page: Page) {
  await openBook(page);
  await page.getByRole("button", { name: "Create book" }).click();
  await prose(page).focus();
  await page.keyboard.type("First paragraph.");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Second paragraph.");
  await expect(page.getByRole("status")).toHaveText("Saved");
}

export async function addPicture(
  page: Page,
  file: ChosenFile,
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

async function downloaded(page: Page, click: () => Promise<void>) {
  const downloading = page.waitForEvent("download");
  await click();
  const path = await (await downloading).path();
  if (!path) throw new Error("Download is missing");
  return readFile(path);
}

export async function exportTransfer(page: Page): Promise<ChosenFile> {
  await openMoreDownloads(page);
  const buffer = await downloaded(page, () =>
    transfer(page)
      .getByRole("button", { name: "Export JSON (pictures not included)" })
      .click(),
  );
  return { name: "book.json", mimeType: "application/json", buffer };
}

/** Download a full backup and choose it back for the replacement check. */
export async function checkFullBackup(page: Page) {
  await openMoreDownloads(page);
  const buffer = await downloaded(page, () =>
    replacement(page)
      .getByRole("button", { name: "Download backup of current book" })
      .click(),
  );
  await replacement(page)
    .getByLabel("Choose the downloaded backup to check")
    .setInputFiles({
      name: "book.novelway",
      mimeType: "application/zip",
      buffer,
    });
}

export async function chooseTransfer(page: Page, file: ChosenFile) {
  await openMoreDownloads(page);
  await transfer(page)
    .getByLabel("Import JSON (pictures not included)")
    .setInputFiles(file);
}

/** The stored active book as raw data, read without claiming editing. */
export function storedBook(page: Page) {
  return page.evaluate(async () => {
    const path = "/src/platform/browser/writing-repository.ts";
    const {
      BrowserWritingRepository,
    }: typeof import("../../src/platform/browser/writing-repository") =
      await import(path);
    const repository = new BrowserWritingRepository();
    try {
      return JSON.parse(JSON.stringify(await repository.load())) as {
        revision: number;
        book: {
          title: string;
          activity: unknown[];
          chapter: { document: { blocks: Record<string, unknown>[] } } | null;
        };
      } | null;
    } finally {
      repository.close();
    }
  });
}

/** Stored picture records with byte lengths, to prove they are unchanged. */
export function storedAssets(page: Page) {
  return page.evaluate(async () => {
    const path = "/src/platform/browser/writing-database.ts";
    const {
      WritingDatabase,
      WRITING_DATABASE_NAME,
    }: typeof import("../../src/platform/browser/writing-database") =
      await import(path);
    const db = new WritingDatabase(WRITING_DATABASE_NAME);
    try {
      return (await db.assets.toArray()).map((row) => ({
        metadata: row.metadata,
        original: row.original.byteLength,
        display: row.display.byteLength,
      }));
    } finally {
      db.close();
    }
  });
}

export async function assetBytes(page: Page) {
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
