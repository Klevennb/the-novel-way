import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";
import {
  bookWith,
  chapter,
  longChapter,
  paragraph,
  replaceStoredBook,
  revisedBook,
  seedBook,
} from "./reader-fixtures";
import { prose } from "./transfer-helpers";
import { downloadCurrentPdf, inspectPdf, printStatus } from "./print-fixtures";

/** Enough text that one PDF takes a few seconds to make. */
const bulk = (count: number) =>
  Array.from({ length: count }, (_, index) =>
    longChapter(`bulk-${index}`, `Bulk ${index + 1}`, 120),
  );
const download = (page: import("@playwright/test").Page, name: RegExp) =>
  page.getByRole("button", { name });

test("a book changed elsewhere is never exported as stale text", async ({
  page,
}) => {
  test.setTimeout(240_000);
  const saved = bookWith([
    chapter("c1", "Arrival", [paragraph("p1", "Original sentence.")]),
    ...bulk(4),
  ]);
  await seedBook(page, saved);
  await openBook(page, "print");
  await expect(printStatus(page)).toContainText("PDF ready", {
    timeout: 120_000,
  });

  // Another tab saves new text; this page notices through polling.
  await replaceStoredBook(
    page,
    revisedBook(saved, [
      chapter("c1", "Arrival", [paragraph("p1", "Revised sentence.")]),
      ...bulk(4),
    ]),
  );
  const earlier = download(page, /^Download earlier PDF \(saved revision/);
  await expect(earlier).toBeVisible({ timeout: 15_000 });
  await expect(download(page, /^Download PDF$/)).toBeDisabled();
  await expect(page.locator(".print-ranges caption")).toContainText(
    "Pages in the earlier PDF",
  );
  const downloading = page.waitForEvent("download");
  await earlier.click();
  const old = await downloading;
  expect(old.suggestedFilename()).toMatch(/\(revision \d+\)\.pdf$/);
  const oldPath = await old.path();
  if (!oldPath) throw new Error("Earlier PDF is unavailable");
  const { readFile } = await import("node:fs/promises");
  const oldText = (await inspectPdf(page, await readFile(oldPath), [])).pages[0]
    ?.text;
  expect(oldText).toContain("Original sentence.");

  await expect(printStatus(page)).toContainText("PDF ready", {
    timeout: 120_000,
  });
  await expect(earlier).toBeHidden();
  const current = await downloadCurrentPdf(page);
  const text = (await inspectPdf(page, current.bytes, [])).pages[0]?.text;
  expect(text).toContain("Revised sentence.");
  expect(text).not.toContain("Original sentence.");
});

test("making a PDF can be cancelled and tried again", async ({ page }) => {
  test.setTimeout(240_000);
  await seedBook(page, bookWith(bulk(8)));
  await openBook(page, "print");
  await expect(printStatus(page)).toContainText("Making the PDF");
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(printStatus(page)).toHaveText(
    "Making the PDF was cancelled. Nothing was downloaded.",
  );
  await expect(download(page, /^Download PDF$/)).toBeDisabled();
  await expect(page.getByRole("button", { name: "Cancel" })).toBeHidden();
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(printStatus(page)).toContainText("PDF ready", {
    timeout: 120_000,
  });
  await expect(page.getByRole("button", { name: "Try again" })).toBeHidden();
});

/** Track the longest main-thread stall from now on, in milliseconds. */
const watchStalls = (page: import("@playwright/test").Page) =>
  page.evaluate(() => {
    const state = { last: performance.now(), longest: 0 };
    const timer = setInterval(() => {
      const now = performance.now();
      state.longest = Math.max(state.longest, now - state.last);
      state.last = now;
    }, 10);
    Object.assign(window, { stalls: { state, timer } });
  });
const longestStall = (page: import("@playwright/test").Page) =>
  page.evaluate(() => {
    const { state, timer } = (
      window as unknown as {
        stalls: { state: { longest: number }; timer: number };
      }
    ).stalls;
    clearInterval(timer);
    return state.longest;
  });

test("writing stays responsive and saves while a PDF is being made", async ({
  page,
  context,
}) => {
  test.setTimeout(240_000);
  await seedBook(page, bookWith([chapter("c1", "Arrival", []), ...bulk(3)]));
  await openBook(page);
  await expect(prose(page)).toBeVisible();
  const saved = page.getByRole("status").first();

  // Baseline: the same typing and saving with no PDF being made.
  await watchStalls(page);
  await prose(page).click();
  await page.keyboard.type("Typed before printing. ", { delay: 15 });
  await expect(saved).toHaveText("Saved");
  const baseline = await longestStall(page);

  const printing = await context.newPage();
  await openBook(printing, "print");
  await expect(printStatus(printing)).toContainText("Making the PDF");
  // A background tab's timers are throttled; type in the front tab.
  await page.bringToFront();
  await watchStalls(page);
  await prose(page).click();
  await page.keyboard.press("End");
  await page.keyboard.type("Typed while the PDF is made.", { delay: 15 });
  await expect(saved).toHaveText("Saved");
  const during = await longestStall(page);
  await expect(printStatus(printing)).not.toContainText("PDF ready");
  expect(during).toBeLessThan(Math.max(baseline * 2, baseline + 250));

  // The saved change reaches the print page and its PDF.
  await expect(printStatus(printing)).toContainText("PDF ready", {
    timeout: 180_000,
  });
  const current = await downloadCurrentPdf(printing);
  const facts = await inspectPdf(printing, current.bytes, []);
  expect(facts.pages[0]?.text).toContain("Typed while the PDF is made.");
});
