import { openBook } from "./book-navigation";
import { defaultReadingPreferences } from "../../src/features/reader";
import { readFile } from "node:fs/promises";
import { inspectPdf } from "./print-fixtures";
import { expect, test } from "./fixtures";
import {
  bookWith,
  chapter,
  longChapter,
  seedBook,
  storedReading,
  paragraph,
  replaceStoredBook,
  revisedBook,
  decodablePicture,
  withoutChapter,
} from "./reader-fixtures";

test("fixed pages share downloads, navigate chapters and return to semantic scrolling", async ({
  page,
}) => {
  const saved = bookWith([
    longChapter("c1", "Arrival", 12),
    chapter("c2", "Departure", []),
  ]);
  await seedBook(page, saved);
  await openBook(page, "reader");
  await expect(page.locator("#reader-chapter-title")).toHaveText("Arrival");
  await page.getByRole("button", { name: "Fixed pages", exact: true }).click();
  await expect(page.locator(".fixed-pdf")).toHaveAttribute(
    "data-artifact-key",
    /.+/,
    { timeout: 60000 },
  );
  await expect(page.locator(".fixed-pdf .textLayer").first()).toBeVisible();
  await page.getByRole("button", { name: "Next page", exact: true }).click();
  await expect(page.locator(".fixed-reader [role=status]")).toContainText(
    "Page 2 of",
  );
  await page.locator(".fixed-pdf").focus();
  await page.keyboard.press("PageUp");
  await expect(page.locator(".fixed-reader [role=status]")).toContainText(
    "Page 1 of",
  );
  await page.getByRole("button", { name: "Zoom in", exact: true }).click();
  await page.getByRole("button", { name: "Fit width", exact: true }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download PDF", exact: true }).click();
  expect((await download).suggestedFilename()).toBe("manuscript.pdf");
  await page
    .locator(".reader-sidebar")
    .getByRole("button", { name: /Departure/ })
    .click();
  await expect(page.locator(".fixed-reader [role=status]")).toContainText(
    "Page 3 of",
  );
  await expect
    .poll(
      async () => (await storedReading(page, saved.book.id))?.fixed?.pageIndex,
    )
    .toBe(2);
  await page
    .getByRole("button", { name: "Scrolling reading", exact: true })
    .click();
  await expect(page.locator("#reader-chapter-title")).toHaveText("Departure");
  await expect(page.locator(".fixed-pdf .page")).toHaveCount(0);
});

test("mobile fit width retains front matter, links, selectable text and exported page totals", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const saved = bookWith([
    chapter("c1", "Arrival", [paragraph("p1", "The tide was turning.")]),
    chapter("c2", "Departure", []),
  ]);
  await seedBook(page, saved);
  // Store a complete validated print layout, with both front-matter choices.
  await page.evaluate(async (id) => {
    const path = "/src/features/print/content.ts";
    const { defaultPrintLayout } = await import(path);
    const storePath = "/src/platform/browser/print-store.ts";
    const { BrowserPrintLayoutStore } = await import(storePath);
    const store = new BrowserPrintLayoutStore();
    await store.save(id, {
      ...defaultPrintLayout,
      frontMatter: { titlePage: true, contents: true },
    });
    store.close();
  }, saved.book.id);
  await openBook(page, "reader");
  await page.getByRole("button", { name: "Fixed pages", exact: true }).click();
  await expect(page.locator(".fixed-pdf")).toHaveAttribute(
    "data-artifact-key",
    /.+/,
    { timeout: 60000 },
  );
  await expect(page.locator(".fixed-reader [role=status]")).toHaveText(
    "Page 3 of 4",
  );
  await page
    .getByRole("button", { name: "Previous page", exact: true })
    .click();
  await expect(page.locator(".fixed-reader [role=status]")).toHaveText(
    "Page 2 of 4",
  );
  await page.locator(".fixed-pdf .annotationLayer a").last().click();
  await expect(page.locator(".fixed-reader [role=status]")).toHaveText(
    "Page 4 of 4",
  );
  await page.getByRole("button", { name: "Zoom in", exact: true }).click();
  await page.getByRole("button", { name: "Fit width", exact: true }).click();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  const waiting = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download PDF", exact: true }).click();
  const path = await (await waiting).path();
  if (!path) throw new Error("No download");
  const facts = await inspectPdf(page, await readFile(path), ["c1", "c2"]);
  expect(facts.pages).toHaveLength(4);
  expect(facts.destinations).toEqual({ c1: 3, c2: 4 });
  await page
    .getByRole("button", { name: "Previous page", exact: true })
    .click();
  await expect(
    page
      .locator(".fixed-pdf .textLayer")
      .filter({ hasText: "The tide was turning." }),
  ).toBeVisible();
  const selected = await page
    .locator(".fixed-pdf .textLayer")
    .filter({ hasText: "The tide was turning." })
    .evaluate((element) => {
      const range = document.createRange();
      range.selectNodeContents(element);
      const selection = getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      return selection?.toString();
    });
  expect(selected).toContain("The tide was turning.");
  for (const control of await page
    .locator(".fixed-reader nav button, .fixed-reader nav a")
    .all()) {
    const bounds = await control.boundingBox();
    expect(bounds?.height).toBeGreaterThanOrEqual(44);
  }
  const titleBox = await page.locator(".reader-book-title").boundingBox();
  expect(titleBox?.height).toBeLessThan(50);
  await page.screenshot({ path: test.info().outputPath("mobile.png") });
});

test("regeneration follows surviving passages and changed typography; failed pictures leave scrolling available", async ({
  page,
}) => {
  const picture = await decodablePicture();
  const saved = bookWith([longChapter("c1", "Arrival", 12)]);
  await seedBook(page, saved, [picture]);
  await openBook(page, "reader");
  await page.getByRole("button", { name: "Fixed pages", exact: true }).click();
  const surface = page.locator(".fixed-pdf");
  await expect(surface).toHaveAttribute("data-artifact-key", /.+/, {
    timeout: 60000,
  });
  const firstKey = await surface.getAttribute("data-artifact-key");
  await page.getByRole("button", { name: "Next page", exact: true }).click();
  await expect
    .poll(
      async () => (await storedReading(page, saved.book.id))?.position?.blockId,
    )
    .not.toBeNull();
  await page.evaluate(async (id) => {
    const path = "/src/platform/browser/print-store.ts";
    const { BrowserPrintLayoutStore } = await import(path);
    const store = new BrowserPrintLayoutStore();
    const layout = await store.load(id);
    const contentPath = "/src/features/print/content.ts";
    const { openPrintLayout } = await import(contentPath);
    await store.save(id, { ...openPrintLayout(layout).layout, fontSize: 14 });
    store.close();
  }, saved.book.id);
  await expect
    .poll(() => surface.getAttribute("data-artifact-key"), { timeout: 60000 })
    .not.toBe(firstKey);
  await expect(surface).toHaveAttribute("data-artifact-key", /.+/);
  const newer = revisedBook(saved, [
    chapter("c1", "Arrival", [
      paragraph("replacement", "A surviving new passage."),
    ]),
  ]);
  await replaceStoredBook(page, newer);
  await expect(page.locator(".fixed-reader [role=status]")).toHaveText(
    "Page 1 of 1",
    { timeout: 60000 },
  );
  const illustrated = revisedBook(newer, [
    chapter("c1", "Arrival", [
      paragraph("replacement", "A surviving new passage."),
      {
        id: "picture",
        kind: "picture",
        assetId: picture.metadata.id,
        caption: "Harbour",
        alt: "Harbour",
        decorative: false,
        width: "full",
      },
    ]),
  ]);
  const beforePicture = await surface.getAttribute("data-artifact-key");
  await replaceStoredBook(page, illustrated);
  await expect
    .poll(() => surface.getAttribute("data-artifact-key"), { timeout: 60000 })
    .not.toBe(beforePicture);
  await expect(surface).toHaveAttribute("data-artifact-key", /.+/);
  await expect(page.locator(".fixed-reader [role=status]")).toContainText(
    "Page",
  );
  const missing = await decodablePicture();
  const broken = revisedBook(illustrated, [
    chapter("c1", "Arrival", [
      {
        id: "picture",
        kind: "picture",
        assetId: missing.metadata.id,
        caption: "Harbour",
        alt: "Harbour",
        decorative: false,
        width: "full",
      },
    ]),
  ]);
  await replaceStoredBook(page, broken);
  await expect(page.locator(".fixed-reader [role=status]")).toContainText(
    "missing or damaged",
    { timeout: 60000 },
  );
  await expect(
    page.getByRole("button", { name: "Download PDF", exact: true }),
  ).toBeDisabled();
  await page
    .getByRole("button", { name: "Scrolling reading", exact: true })
    .click();
  await expect(page.locator("#reader-chapter")).toBeVisible();
  await expect(page.locator("#reader-problems")).toContainText(
    "cannot be shown",
  );
});

test("mode round trip preserves a nonzero offset on a later page despite duplicate block IDs", async ({
  page,
}) => {
  const saved = bookWith([
    longChapter("c1", "Arrival", 24),
    chapter("c2", "Departure", [
      paragraph("c1-p11", "Different chapter, same valid block ID."),
    ]),
  ]);
  await seedBook(page, saved, [], {
    preferences: { ...defaultReadingPreferences },
    position: {
      chapterId: "c1",
      chapterIndex: 0,
      blockId: "c1-p11",
      blockIndex: 10,
      offset: 90,
    },
  });
  await openBook(page, "reader");
  await expect(page.locator("#reader-chapter-title")).toHaveText("Arrival");
  await expect(
    page.locator('.reader-text [data-block-id="c1-p11"]'),
  ).toBeVisible();
  await page.getByRole("button", { name: "Fixed pages", exact: true }).click();
  await expect(page.locator(".fixed-pdf")).toHaveAttribute(
    "data-artifact-key",
    /.+/,
    { timeout: 60000 },
  );
  await expect(page.locator(".fixed-reader [role=status]")).toContainText(
    "Page 2 of",
  );
  await expect
    .poll(
      async () => (await storedReading(page, saved.book.id))?.position?.blockId,
    )
    .toBe("c1-p11");
  expect(
    (await storedReading(page, saved.book.id))?.position?.offset,
  ).toBeGreaterThan(0);
  await page
    .getByRole("button", { name: "Scrolling reading", exact: true })
    .click();
  await expect(page.locator("#reader-chapter-title")).toHaveText("Arrival");
  await expect
    .poll(
      async () => (await storedReading(page, saved.book.id))?.position?.blockId,
    )
    .toBe("c1-p11");
});

test("viewer reads exact artifact bytes and releases cancelled and completed workers", async ({
  page,
}) => {
  await seedBook(
    page,
    bookWith([chapter("c1", "Arrival", [paragraph("p1", "A short passage.")])]),
  );
  await openBook(page, "reader");
  await page.getByRole("button", { name: "Fixed pages", exact: true }).click();
  await expect(page.locator(".fixed-pdf")).toHaveAttribute(
    "data-artifact-key",
    /.+/,
    { timeout: 60000 },
  );
  const waiting = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download PDF", exact: true }).click();
  const path = await (await waiting).path();
  if (!path) throw new Error("Missing download");
  const data = [...(await readFile(path))];
  await page
    .getByRole("button", { name: "Scrolling reading", exact: true })
    .click();
  const result = await page.evaluate(async (data) => {
    const path = "/src/features/print/viewer.ts";
    const { mountPdf } = await import(path);
    const OriginalWorker = window.Worker;
    const live = new Set<Worker>();
    window.Worker = class extends OriginalWorker {
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, options);
        live.add(this);
      }
      terminate() {
        live.delete(this);
        super.terminate();
      }
    };
    const container = document.createElement("div");
    container.style.cssText =
      "position:absolute;top:0;left:0;width:400px;height:500px;overflow:auto";
    document.body.append(container);
    try {
      const controller = new AbortController();
      const pending = mountPdf(
        container,
        new Uint8Array(data),
        () => {},
        { page: 1 },
        controller.signal,
      );
      controller.abort();
      const cancelled = await pending.then(
        () => false,
        (error: unknown) =>
          error instanceof DOMException && error.name === "AbortError",
      );
      const mounted = await mountPdf(container, new Uint8Array(data), () => {});
      const exact =
        [...(await mounted.readBytes())].every(
          (value, index) => value === data[index],
        ) && (await mounted.readBytes()).length === data.length;
      await mounted.close();
      return {
        exact,
        cancelled,
        live: live.size,
        children: container.childElementCount,
      };
    } finally {
      window.Worker = OriginalWorker;
      container.remove();
    }
  }, data);
  expect(result).toEqual({
    exact: true,
    cancelled: true,
    live: 0,
    children: 0,
  });
});

test("removing the last chapter withdraws fixed pages and keeps the empty-state navigation", async ({
  page,
}) => {
  const saved = bookWith([
    chapter("c1", "Arrival", [paragraph("p1", "The tide returned.")]),
  ]);
  await seedBook(page, saved);
  await openBook(page, "reader");
  await page.getByRole("button", { name: "Fixed pages", exact: true }).click();
  await expect(page.locator(".fixed-pdf")).toHaveAttribute(
    "data-artifact-key",
    /.+/,
    { timeout: 60000 },
  );
  await replaceStoredBook(page, withoutChapter(saved, "c1"));
  await expect(page.locator(".fixed-reader [role=status]")).toContainText(
    "no chapters",
    { timeout: 30000 },
  );
  await expect(page.locator(".fixed-pdf .page")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Download PDF", exact: true }),
  ).toBeDisabled();
  await page
    .getByRole("button", { name: "Scrolling reading", exact: true })
    .click();
  await expect(page.locator("#reader-message")).toContainText("no chapters");
  await expect(
    page.getByRole("link", { name: "Write", exact: true }),
  ).toBeVisible();
});
