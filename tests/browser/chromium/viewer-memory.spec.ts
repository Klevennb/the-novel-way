import { openBook } from "../book-navigation";
import { test, expect } from "../fixtures";
import { largeBook, seedLargeBook } from "../release-fixtures";

/** Garbage-collected heap growth tolerated across later viewing cycles. */
const STEADY_STATE_GROWTH_BYTES = 150_000;

test(
  "repeatedly opening fixed pages reaches a steady heap and keeps page landmarks",
  { tag: "@stress" },
  async ({ browser }) => {
    test.setTimeout(300_000);
    // The suite's V8 coverage retains per-function data and would mask a steady
    // heap, so measure in a separate, uninstrumented page.
    const context = await browser.newContext({
      baseURL: test.info().project.use.baseURL,
    });
    const page = await context.newPage();
    await seedLargeBook(page, largeBook(20_000, 10, 2));
    await openBook(page, "reader");
    await expect(page.locator("#reader-chapter-title")).toHaveText("Chapter 1");
    const session = await page.context().newCDPSession(page);
    const heap = async () => {
      await session.send("HeapProfiler.collectGarbage");
      return (await session.send("Runtime.getHeapUsage")).usedSize;
    };
    const sizes: number[] = [];
    for (let cycle = 0; cycle < 16; cycle++) {
      await page
        .getByRole("button", { name: "Fixed pages", exact: true })
        .click();
      await expect(page.locator(".fixed-pdf")).toHaveAttribute(
        "data-artifact-key",
        /.+/,
        { timeout: 120_000 },
      );
      // PDF.js localization still labels each page for assistive technology.
      await expect(page.locator(".fixed-pdf .page").first()).toHaveAttribute(
        "aria-label",
        // Fluent isolates the number with bidirectional marks.
        /^Page \u2068?1\u2069?$/,
      );
      await page
        .getByRole("button", { name: "Scrolling reading", exact: true })
        .click();
      await expect(page.locator(".fixed-pdf .page")).toHaveCount(0);
      sizes.push(await heap());
    }
    // Each viewer once retained ~80 KB of localization bundles, forever.
    // Medians tolerate a single transient collection spike.
    const median = (values: number[]) =>
      [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;
    const settled = median(sizes.slice(8, 11));
    const latest = median(sizes.slice(-3));
    expect(latest - settled).toBeLessThan(STEADY_STATE_GROWTH_BYTES);
    await context.close();
  },
);
