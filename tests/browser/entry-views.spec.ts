import { test, expect } from "./fixtures";
import { withDatabase } from "./reader-fixtures";
import { downloadCurrentPdf, inspectPdf } from "./print-fixtures";
import type { Page } from "@playwright/test";

const authoring = (page: Page) =>
  withDatabase(
    page,
    `const tx = db.transaction(["books","control","heads"]);
  return Promise.all(["books","control","heads"].map(name => request(tx.objectStore(name).getAll())));`,
  );

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.evaluate(async () => {
    const path = "/tests/browser/entry-fixtures.ts";
    const { seedPageEntries }: typeof import("./entry-fixtures") = await import(
      path
    );
    await seedPageEntries();
  });
});

test("read-only routes follow one copy, including pending PDF work, without taking control", async ({
  page,
  context,
}) => {
  const before = await authoring(page);
  await page.goto("/progress.html?entry=entry-b");
  await expect(page.locator("#progress-title")).toHaveText("Second");
  await expect(page.locator("#progress-total")).toHaveText("3");
  await expect(
    page.getByRole("link", { name: "Set or revise writing goal" }),
  ).toHaveAttribute("href", /writing\.html\?entry=entry-b#writing-goal$/);
  await page.getByRole("link", { name: "print layout settings" }).click();
  await expect(page.locator(".print-book")).toContainText("Second");
  await expect(page.getByLabel("Text size (pt)")).toHaveValue("11");
  await page.getByLabel("Text size (pt)").fill("13");
  const other = await context.newPage();
  await other.goto("/print.html?entry=entry-a");
  await expect(other.getByLabel("Text size (pt)")).toHaveValue("14");
  const pdf = await downloadCurrentPdf(page);
  expect((await inspectPdf(page, pdf.bytes, [])).pages[0]?.text).toContain(
    "Second copy only",
  );
  await page.getByRole("link", { name: "Read book" }).click();
  await expect(page.locator(".reader-text")).toHaveText("Second copy only");
  await expect(page.locator(".fixed-reader a")).toHaveAttribute(
    "href",
    /print\.html\?entry=entry-b$/,
  );
  await page.getByRole("button", { name: "Reading settings" }).click();
  await page.getByLabel("Text size (px)").fill("25");
  await page.keyboard.press("Escape");
  await other.goto("/reader.html?entry=entry-a");
  await expect(other.locator(".reader-text p").first()).toHaveCSS(
    "font-size",
    "27px",
  );
  await expect(other.locator(".reader-text")).toHaveText("First manuscript");
  await expect
    .poll(async () =>
      page.evaluate(async () => {
        const path = "/src/platform/browser/backup-repository.ts";
        const {
          BrowserBackupRepository,
        }: typeof import("../../src/platform/browser/backup-repository") =
          await import(path);
        return Promise.all(
          ["entry-a", "entry-b"].map(async (entryId) => {
            const repo = new BrowserBackupRepository(undefined, { entryId });
            const snapshot = await repo.snapshot();
            repo.close();
            return [
              snapshot?.reading?.preferences.size,
              snapshot?.reading?.position?.offset,
              snapshot?.print?.fontSize,
            ];
          }),
        );
      }),
    )
    .toEqual([
      [27, 0, 14],
      [25, 0, 13],
    ]);
  expect(await authoring(page)).toEqual(before);
  await page.getByRole("link", { name: "Write", exact: true }).click();
  await expect(page).toHaveURL(/writing\.html\?entry=entry-b$/);
  await expect(
    page.getByRole("link", { name: "Writing progress" }),
  ).toHaveAttribute("href", /progress\.html\?entry=entry-b$/);
  await other.close();
});

test("missing explicit entries never fall back to the original book", async ({
  page,
}) => {
  const before = await authoring(page);
  for (const route of ["reader", "print", "progress"]) {
    await page.goto("/" + route + ".html?entry=missing");
    await expect(
      page.getByRole("heading", { name: "This novel is not in your library" }),
    ).toBeVisible();
    await expect(page.getByText("First manuscript")).toHaveCount(0);
  }
  expect(await authoring(page)).toEqual(before);
});

test("a delayed reading position stays with its copy and survives a backup round trip", async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const readerPath = "/src/features/reader/index.ts";
    const storePath = "/src/platform/browser/reading-store.ts";
    const backupPath = "/src/platform/browser/backup-repository.ts";
    const { ReadingSession }: typeof import("../../src/features/reader") =
      await import(readerPath);
    const {
      BrowserReadingStore,
    }: typeof import("../../src/platform/browser/reading-store") = await import(
      storePath
    );
    const {
      BrowserBackupRepository,
    }: typeof import("../../src/platform/browser/backup-repository") =
      await import(backupPath);
    const first = new BrowserBackupRepository(undefined, {
      entryId: "entry-a",
    });
    const second = new BrowserBackupRepository(undefined, {
      entryId: "entry-b",
    });
    const original = await first.snapshot();
    const chapter = original?.active.book.chapter;
    if (!original || !chapter) throw new Error("Missing seeded chapter");
    const id = original.active.book.id;
    const a = new BrowserReadingStore(undefined, "entry-a");
    const b = new BrowserReadingStore(undefined, "entry-b");
    const session = await ReadingSession.open(a, id);
    const position = {
      chapterId: chapter.id,
      chapterIndex: 0,
      blockId: chapter.document.blocks[0]?.id ?? null,
      blockIndex: 0,
      offset: 4,
    };
    session.setPosition(position);
    const copy = await ReadingSession.open(b, id);
    copy.setPosition({ ...position, offset: 8 });
    await copy.flush();
    await session.flush();
    const saved = await second.snapshot();
    if (!saved) throw new Error("Missing second snapshot");
    copy.setPosition({ ...position, offset: 1 });
    await copy.flush();
    await second.activate(await second.stage(saved));
    const offsets = [
      (await first.snapshot())?.reading?.position?.offset,
      (await second.snapshot())?.reading?.position?.offset,
    ];
    session.dispose();
    copy.dispose();
    a.close();
    b.close();
    first.close();
    second.close();
    return offsets;
  });
  expect(result).toEqual([4, 8]);
});
