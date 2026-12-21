import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";
import {
  bookWith,
  chapter,
  decodablePicture,
  longChapter,
  paragraph,
  seedBook,
  withDatabase,
} from "./reader-fixtures";
import { printStatus } from "./print-fixtures";
import type { PrintLayout } from "../../src/features/print/content";

const layout: PrintLayout = {
  trim: "5x8",
  font: "sans",
  fontSize: 10.5,
  lineHeight: 1.5,
  marginVertical: 0.6,
  marginHorizontal: 0.7,
  indent: 2,
  paragraphSpacing: 0.25,
  pictureWidths: { small: 25, medium: 50 },
  frontMatter: { titlePage: true, contents: true },
};

/** WCAG's enhanced touch-target size, in CSS pixels. */
const MIN_TARGET = 44;
/**
 * Firefox lays out in 1/60 px units and Playwright reports boxes as floats,
 * so a 44 px control can measure 43.99997 px.
 */
const LAYOUT_ROUNDING = 0.01;

test("full backups and book transfers carry the print layout", async ({
  page,
}) => {
  const saved = bookWith([longChapter("c1", "Arrival", 5)]);
  await seedBook(page, saved);
  const result = await page.evaluate(
    async ({ bookId, layout }) => {
      const backupPath = "/src/platform/browser/backup-repository.ts";
      const printPath = "/src/platform/browser/print-store.ts";
      const recoveryPath = "/src/features/recovery/index.ts";
      const {
        BrowserBackupRepository,
      }: typeof import("../../src/platform/browser/backup-repository") =
        await import(backupPath);
      const {
        BrowserPrintLayoutStore,
      }: typeof import("../../src/platform/browser/print-store") = await import(
        printPath
      );
      const recovery: typeof import("../../src/features/recovery") =
        await import(recoveryPath);
      const local = new BrowserPrintLayoutStore();
      await local.save(bookId, layout);
      local.close();
      const source = new BrowserBackupRepository();
      const snapshot = await source.snapshot();
      source.close();
      if (!snapshot) throw new Error("No book was seeded.");
      const restoredName = `print-backup-${crypto.randomUUID()}`;
      const restored = new BrowserBackupRepository(restoredName);
      const decoded = await recovery.decodeBackup(
        await recovery.encodeBackup(snapshot),
      );
      await restored.activate(
        await restored.stage(decoded, { expected: null }),
      );
      restored.close();
      const transferredName = `print-transfer-${crypto.randomUUID()}`;
      const transferred = new BrowserBackupRepository(transferredName);
      await recovery.importTransfer(
        transferred,
        recovery.decodeTransfer(
          recovery.encodeTransfer(
            recovery.createTransfer(snapshot, "2026-12-10T08:00:00.000Z"),
          ),
        ),
        null,
      );
      transferred.close();
      const stores = [restoredName, transferredName].map(
        (name) => new BrowserPrintLayoutStore(name),
      );
      const layouts = await Promise.all(
        stores.map((store) => store.load(bookId)),
      );
      for (const store of stores) store.close();
      for (const name of [restoredName, transferredName])
        await new Promise((resolve) => {
          indexedDB.deleteDatabase(name).onsuccess = resolve;
        });
      return { snapshot: snapshot.print, layouts };
    },
    { bookId: saved.book.id, layout },
  );
  expect(result.snapshot).toEqual(layout);
  expect(result.layouts).toEqual([layout, layout]);

  // The print page opens with the carried layout.
  await openBook(page, "print");
  await expect(page.getByLabel("Page size")).toHaveValue("5x8");
  await expect(page.getByLabel("Font", { exact: true })).toHaveValue("sans");
  await expect(
    page.getByRole("checkbox", { name: "Title page", exact: true }),
  ).toBeChecked();
  await expect(
    page.getByRole("checkbox", { name: "Contents", exact: true }),
  ).toBeChecked();
  await expect(printStatus(page)).toContainText("PDF ready", {
    timeout: 60_000,
  });
  await expect(page.locator(".print-ranges tbody tr").first()).toContainText(
    "Front matter",
  );
});

test("a missing picture file stops printing with an actionable message", async ({
  page,
}) => {
  const picture = await decodablePicture();
  await seedBook(
    page,
    bookWith([
      chapter("c1", "Arrival", [
        paragraph("p1", "Before the picture."),
        {
          id: "pic",
          kind: "picture",
          assetId: picture.metadata.id,
          caption: "Gone",
          alt: "Harbour",
          decorative: false,
          width: "full",
        },
      ]),
    ]),
    [picture],
  );
  await withDatabase(
    page,
    `const tx = db.transaction("assets", "readwrite");
     await request(tx.objectStore("assets").delete(argument));`,
    picture.metadata.id,
  );
  await openBook(page, "print");
  await expect(printStatus(page)).toHaveText(
    "A picture in “Arrival” is missing or damaged, so no PDF was made. Reattach it from the Pictures panel in the editor, or restore a full backup.",
  );
  await expect(
    page.getByRole("button", { name: "Download PDF", exact: true }),
  ).toBeDisabled();
});

for (const width of [360, 1024]) {
  test(`the print page fits a ${width}px screen with usable controls`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width, height: 800 });
    await seedBook(
      page,
      bookWith([chapter("c1", "A".repeat(90), [paragraph("p1", "Words.")])]),
    );
    await openBook(page, "print");
    await expect(printStatus(page)).toContainText("PDF ready", {
      timeout: 60_000,
    });
    await page.screenshot({
      path: testInfo.outputPath(`print-${width}.png`),
      fullPage: true,
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    for (const control of await page
      .locator(
        // A checkbox's target is its whole label row, which wraps it.
        ".print-panel button:visible, .print-header a, .print-layout input:not([type=checkbox]), .print-layout select, .print-check label",
      )
      .all()) {
      const box = await control.boundingBox();
      expect(box?.height).toBeGreaterThanOrEqual(MIN_TARGET - LAYOUT_ROUNDING);
    }
    // Each front-matter checkbox sits inside its measured label row.
    await expect(page.locator(".print-check input")).toHaveCount(2);
    await expect(
      page.locator(".print-check label:has(> input[type=checkbox])"),
    ).toHaveCount(2);
    // Keyboard users reach the download before the layout form.
    for (const name of ["Bookshelf", "Write", "Read book"]) {
      await page.keyboard.press("Tab");
      await expect(page.getByRole("link", { name })).toBeFocused();
    }
    await page.keyboard.press("Tab");
    await expect(
      page.getByRole("button", { name: "Download PDF", exact: true }),
    ).toBeFocused();
  });
}
