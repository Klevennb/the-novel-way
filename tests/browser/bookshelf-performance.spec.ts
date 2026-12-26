import type { Page } from "@playwright/test";
import { test, expect } from "./fixtures";
import { largeBook } from "./release-fixtures";
import { NOW } from "./reader-fixtures";
import { png } from "../unit/image-fixtures";
import { DISPLAY_EDGE } from "../../src/features/media";

const BOOKS = 100;
const COVER_INTERVAL = 5;
const WORDS = 5_000;

async function seedLibrary(page: Page) {
  await page.goto("/setup.html");
  await page.evaluate(
    async ({ saved, count, interval, cover, now }) => {
      const imports = "/src/platform/browser/novel-import.ts";
      const pictures = "/src/platform/browser/picture-processing.ts";
      const books = "/src/features/book/index.ts";
      const {
        BrowserNovelImport,
      }: typeof import("../../src/platform/browser/novel-import") =
        await import(imports);
      const {
        preparePicture,
      }: typeof import("../../src/platform/browser/picture-processing") =
        await import(pictures);
      const { withCover }: typeof import("../../src/features/book") =
        await import(books);
      const library = new BrowserNovelImport();
      const source = new Blob(
        [Uint8Array.from(atob(cover), (c) => c.charCodeAt(0))],
        { type: "image/png" },
      );
      const asset = await preparePicture(
        source,
        "cover.png",
        crypto.randomUUID(),
        now,
      );
      for (let index = 0; index < count; index++) {
        const id = crypto.randomUUID();
        const illustrated = index % interval === 0;
        const book = withCover(saved.book, illustrated ? id : null);
        book.id = crypto.randomUUID();
        book.title = "Harbour volume " + index;
        book.author = index % 2 === 0 ? "Ada" : "Bea";
        await library.add(
          {
            active: { ...saved, book },
            recovery: [],
            assets: illustrated
              ? [{ ...asset, metadata: { ...asset.metadata, id } }]
              : [],
          },
          false,
        );
      }
    },
    {
      saved: largeBook(WORDS, 5, 0).saved,
      count: BOOKS,
      interval: COVER_INTERVAL,
      cover: Buffer.from(png(1200, 2000)).toString("base64"),
      now: NOW,
    },
  );
}

test(
  "a large shelf searches summaries and reuses display covers",
  { tag: "@stress" },
  async ({ page, browserName }, info) => {
    await seedLibrary(page);
    await page.addInitScript(() => {
      const get = IDBObjectStore.prototype.get;
      IDBObjectStore.prototype.get = function (key) {
        if (this.name === "books" || this.name === "assets")
          performance.mark("read-" + this.name);
        return get.call(this, key);
      };
      document.addEventListener(
        "input",
        () => {
          const start = performance.now();
          requestAnimationFrame(() =>
            performance.measure("shelf-input", { start }),
          );
        },
        { capture: true },
      );
    });
    const start = Date.now();
    await page.goto("/");
    const titles = page.locator("#shelf strong");
    await expect(titles).toHaveCount(BOOKS);
    const listingMs = Date.now() - start;
    const covers = titles.locator("img");
    await expect(covers).toHaveCount(BOOKS / COVER_INTERVAL);
    expect(
      await covers.evaluateAll(
        (images, limit) =>
          images.every(
            (image) =>
              image instanceof HTMLImageElement &&
              image.naturalHeight > 0 &&
              image.naturalHeight <= limit,
          ),
        DISPLAY_EDGE,
      ),
    ).toBe(true);
    const reads = () =>
      page.evaluate(() => ({
        books: performance.getEntriesByName("read-books").length,
        assets: performance.getEntriesByName("read-assets").length,
      }));
    const initial = await reads();
    expect(initial.books).toBe(0);
    const search = page.getByRole("searchbox");
    for (const [query, expected] of [
      ["Ada", BOOKS / 2],
      ["Harbour volume 9", 11],
      ["Bea", BOOKS / 2],
      ["Harbour volume 45", 1],
    ] as const) {
      await search.pressSequentially(query);
      await expect(titles).toHaveCount(expected);
      await search.fill("");
      await expect(titles).toHaveCount(BOOKS);
    }
    await expect(covers).toHaveCount(BOOKS / COVER_INTERVAL);
    expect(await reads()).toEqual(initial);
    const times = await page.evaluate(async () => {
      await new Promise(requestAnimationFrame);
      return performance
        .getEntriesByName("shelf-input")
        .map((item) => item.duration)
        .sort((a, b) => a - b);
    });
    expect(times.length).toBeGreaterThan(30);
    const p95Ms = times[Math.ceil(times.length * 0.95) - 1];
    const result = {
      browserName,
      listingMs,
      p95Ms,
      inputs: times.length,
      reads: initial,
    };
    await info.attach("shelf-performance", {
      body: JSON.stringify(result),
      contentType: "application/json",
    });
    console.log(JSON.stringify(result));
  },
);
