import { openBook } from "./book-navigation";
import type { Page } from "@playwright/test";
import { test, expect } from "./fixtures";
import { printStatus } from "./print-fixtures";
import { storedBook } from "./reader-fixtures";
import {
  largeBook,
  seedLargeBook,
  type LargeFixture,
} from "./release-fixtures";
import { downloadFullBackup, takeControlIfNeeded } from "./release-helpers";
import { exportTransfer, prose } from "./transfer-helpers";

const GENERATION = { timeout: 240_000 };
/** Release budgets, recorded with the actual measurements in ticket 28. */
const BUDGET = {
  /** Writing opens and becomes editable. */
  openMs: 15_000,
  /** 95th-percentile key-to-frame latency while another tab paginates. */
  typingP95Ms: 100,
} as const;

const FIXTURES: Record<string, () => LargeFixture> = {
  "50,000-word illustrated": () => largeBook(50_000, 25, 12),
  "150,000-word stress": () => largeBook(150_000, 50, 4),
};

/**
 * Wall-clock time until the writing page shows the chapter and its editing
 * state. A reload may briefly find the previous document's editing lease.
 */
async function timeOpen(page: Page, open: () => Promise<unknown>) {
  const started = Date.now();
  await open();
  await expect(prose(page)).toContainText("The lantern shone", {
    timeout: BUDGET.openMs,
  });
  await expect(page.locator("#ownership")).toHaveText(/This tab|Read-only/);
  return Date.now() - started;
}

/** Type while the print tab lays out pages; latency from key to next frame. */
async function typingDuringPagination(page: Page, print: Page) {
  await openBook(print, "print");
  await expect(printStatus(print)).toContainText("Making the PDF", GENERATION);
  await page.bringToFront();
  await page.evaluate(() => {
    const target = window as unknown as { keyLatencies: number[] };
    target.keyLatencies = [];
    document.addEventListener(
      "keydown",
      () => {
        const started = performance.now();
        requestAnimationFrame(() =>
          setTimeout(() =>
            target.keyLatencies.push(performance.now() - started),
          ),
        );
      },
      { capture: true },
    );
  });
  await prose(page).locator(":scope > p").first().click();
  await page.keyboard.press("End");
  await page.keyboard.type(" and the tide kept turning".repeat(5), {
    delay: 40,
  });
  const paginating = await printStatus(print).innerText();
  await expect(page.getByRole("status")).toHaveText("Saved", GENERATION);
  const latencies = await page.evaluate(() =>
    (window as unknown as { keyLatencies: number[] }).keyLatencies.sort(
      (a, b) => a - b,
    ),
  );
  const at = (share: number) =>
    Math.round(latencies[Math.floor((latencies.length - 1) * share)] ?? 0);
  // Wait for the PDF of the revision just saved, not an earlier one.
  const { revision } = await storedBook(page);
  const generationStarted = Date.now();
  const ready = new RegExp(
    `PDF ready: ([\\d,]+) pages?, made from saved revision ${revision}\\.`,
  );
  await expect(printStatus(print)).toHaveText(ready, GENERATION);
  const pages = Number(
    (await printStatus(print).innerText()).match(ready)?.[1]?.replace(/,/g, ""),
  );
  return {
    keys: latencies.length,
    p50: at(0.5),
    p95: at(0.95),
    max: at(1),
    stillPaginatingAfterTyping: paginating.includes("Making the PDF"),
    pdfReadyAfterTypingMs: Date.now() - generationStarted,
    pages,
  };
}

/** Chromium only: JavaScript heap after garbage collection, in bytes. */
async function heap(page: Page, browserName: string) {
  if (browserName !== "chromium") return null;
  const session = await page.context().newCDPSession(page);
  await session.send("HeapProfiler.collectGarbage");
  const { usedSize } = await session.send("Runtime.getHeapUsage");
  await session.detach();
  return usedSize;
}

async function fixedPagesMemory(page: Page, browserName: string) {
  await openBook(page, "reader");
  await expect(page.locator("#reader-chapter-title")).toHaveText("Chapter 1");
  const before = await heap(page, browserName);
  await page.getByRole("button", { name: "Fixed pages", exact: true }).click();
  await expect(page.locator(".fixed-pdf")).toHaveAttribute(
    "data-artifact-key",
    /.+/,
    GENERATION,
  );
  await expect(page.locator(".fixed-pdf .textLayer").first()).toBeVisible();
  const open = await heap(page, browserName);
  await page
    .getByRole("button", { name: "Scrolling reading", exact: true })
    .click();
  await expect(page.locator(".fixed-pdf .page")).toHaveCount(0);
  const after = await heap(page, browserName);
  return { before, open, after };
}

for (const [name, build] of Object.entries(FIXTURES)) {
  test(
    `${name} book: startup, typing during pagination, memory and backup size`,
    { tag: "@stress" },
    async ({ page, browserName }, testInfo) => {
      test.setTimeout(900_000);
      const fixture = build();
      await seedLargeBook(page, fixture);
      const startupMs = await timeOpen(page, () => openBook(page));
      const reopenMs = await timeOpen(page, () => page.reload());
      const readerStarted = Date.now();
      await openBook(page, "reader");
      await expect(page.locator("#reader-chapter-title")).toHaveText(
        "Chapter 1",
      );
      const readerOpenMs = Date.now() - readerStarted;

      await openBook(page);
      await takeControlIfNeeded(page);
      await expect(prose(page)).toBeEditable();
      const print = await page.context().newPage();
      const typing = await typingDuringPagination(page, print);
      await print.close();
      const backup = await downloadFullBackup(page);
      const transfer = await exportTransfer(page);
      const memory = await fixedPagesMemory(page, browserName);

      const measurements = {
        browser: browserName,
        fixture: name,
        chapters: fixture.saved.book.remainingChapters.length + 1,
        pictures: fixture.pictures.length,
        pictureBytes: fixture.pictureBytes,
        startupMs,
        reopenMs,
        readerOpenMs,
        typing,
        backupBytes: backup.buffer.byteLength,
        transferBytes: transfer.buffer.byteLength,
        heapBytes: memory,
      };
      await testInfo.attach(`release-measurements-${browserName}-${name}`, {
        body: JSON.stringify(measurements, null, 2),
        contentType: "application/json",
      });
      console.log(JSON.stringify(measurements));
      expect(startupMs).toBeLessThan(BUDGET.openMs);
      expect(reopenMs).toBeLessThan(BUDGET.openMs);
      expect(typing.keys).toBeGreaterThan(100);
      expect(typing.p95).toBeLessThan(BUDGET.typingP95Ms);
      expect(typing.pages).toBeGreaterThan(0);
      // Full backups hold every picture file; transfers hold none.
      expect(backup.buffer.byteLength).toBeGreaterThan(fixture.pictureBytes);
      expect(transfer.buffer.byteLength).toBeLessThan(
        backup.buffer.byteLength + JSON.stringify(fixture.saved).length,
      );
      // Leaving fixed pages releases the viewer's document memory.
      if (memory.open !== null && memory.after !== null)
        expect(memory.after).toBeLessThan(memory.open);
    },
  );
}
