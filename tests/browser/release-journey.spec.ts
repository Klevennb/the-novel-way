import type { Page, PlaywrightWorkerArgs } from "@playwright/test";
import { test, expect } from "./fixtures";
import { inspectPdf } from "./print-fixtures";
import { storedBook } from "./reader-fixtures";
import {
  PRIVATE,
  TEMPLATES,
  addNotes,
  addPictureWithNote,
  brainstorm,
  downloadFullBackup,
  downloadReaderPdf,
  organizeChapters,
  reviseGoal,
  setWritingPreferences,
  startFromTemplate,
  takeControlIfNeeded,
  writeFormattedProse,
} from "./release-helpers";
import {
  checkFullBackup,
  chooseTransfer,
  exportTransfer,
  expectPicturesLoaded,
  prose,
  replacement,
  storedAssets,
  type ChosenFile,
} from "./transfer-helpers";
import type { SavedWritingBook } from "../../src/features/book";

const GENERATION = { timeout: 120_000 };
const SECRETS = Object.values(PRIVATE);

const chapterIds = (saved: SavedWritingBook) =>
  [saved.book.chapter, ...saved.book.remainingChapters].flatMap((item) =>
    item ? [item.id] : [],
  );

/** A JSON transfer omits picture files: each picture keeps only its metadata. */
function withoutPictureFiles(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutPictureFiles);
  if (!value || typeof value !== "object") return value;
  const entries = Object.entries(value).filter(
    ([key]) => key !== "assetId" && key !== "omitted",
  );
  return Object.fromEntries(
    entries.map(([key, item]) => [key, withoutPictureFiles(item)]),
  );
}

async function expectReaderPrivate(page: Page) {
  await page.goto("/reader.html");
  await expect(page.locator("#reader-chapter-title")).not.toBeEmpty({
    timeout: 30_000,
  });
  const contents = page.locator(".reader-sidebar");
  let shown = "";
  for (const title of await contents.getByRole("button").allTextContents()) {
    await contents.getByRole("button", { name: title, exact: true }).click();
    await expect(page.locator("#reader-chapter-title")).toHaveText(
      title.replace(/ \(no text yet\)$/, ""),
    );
    const text = await page.locator("body").innerText();
    for (const secret of SECRETS)
      expect(text.toLowerCase()).not.toContain(secret.toLowerCase());
    shown += text;
  }
  expect(shown).toContain("Rain fell on the roofs.");
  expect(shown).toContain("The old light");
}

/** Fixed pages: PDF text/metadata are private-free and page counts agree. */
async function expectFixedPagesConsistent(page: Page, saved: SavedWritingBook) {
  await page.getByRole("button", { name: "Fixed pages", exact: true }).click();
  await expect(page.locator(".fixed-pdf")).toHaveAttribute(
    "data-artifact-key",
    /.+/,
    GENERATION,
  );
  await expect(page.locator(".fixed-pdf .textLayer").first()).toBeVisible();
  const bytes = await downloadReaderPdf(page);
  const pdf = await inspectPdf(page, bytes, chapterIds(saved));
  const text = pdf.pages.map((item) => item.text).join("\n");
  for (const secret of SECRETS) {
    expect(text).not.toContain(secret);
    expect(pdf.metadata).not.toContain(secret);
  }
  expect(text).toContain("Rain fell on the roofs.");
  expect(text).toContain("The old light");
  // Every chapter has a destination, in manuscript order.
  const starts = chapterIds(saved).map((id) => pdf.destinations[id]);
  expect(starts.every((start) => typeof start === "number")).toBe(true);
  expect([...starts].sort((a = 0, b = 0) => a - b)).toEqual(starts);
  await page
    .getByRole("button", { name: "Scrolling reading", exact: true })
    .click();
  return { bytes, pages: pdf.pages.length };
}

/** Progress page counts add up to the PDF's page total. */
async function expectProgressPages(page: Page, total: number) {
  await page.goto("/progress.html");
  const pages = page.locator("#progress-pages");
  await expect(pages).toHaveAttribute("data-state", "current", GENERATION);
  const rows = await pages
    .locator("tbody tr")
    .evaluateAll((items) =>
      items.map((row) =>
        [...row.children].map((cell) => cell.textContent ?? ""),
      ),
    );
  const parts = rows.filter(([name]) => name !== "Total");
  const sum = parts.reduce((count, [, value]) => count + Number(value), 0);
  expect(rows.find(([name]) => name === "Total")?.[1]).toBe(String(total));
  expect(sum).toBe(total);
  await expect(page.locator("#progress-goal-pace")).toContainText(
    "suggested target",
  );
}

/** Open a fresh profile of the other browser and run the check there. */
async function inOtherBrowser(
  {
    playwright,
    browserName,
  }: { playwright: PlaywrightWorkerArgs["playwright"]; browserName: string },
  check: (page: Page) => Promise<void>,
) {
  const other =
    await playwright[
      browserName === "chromium" ? "firefox" : "chromium"
    ].launch();
  const context = await other.newContext();
  try {
    await check(await context.newPage());
  } finally {
    await context.close();
    await other.close();
  }
}

async function restoreBackup(target: Page, file: ChosenFile) {
  await target.goto("http://127.0.0.1:4173/writing.html");
  await target.getByLabel("Choose full backup").setInputFiles(file);
  await expect(target.getByRole("dialog")).toContainText("Release book");
  await target
    .getByRole("button", { name: "Restore this backup", exact: true })
    .click();
  await expect(prose(target)).toBeVisible();
}

async function importTransfer(target: Page, file: ChosenFile) {
  await target.goto("http://127.0.0.1:4173/writing.html");
  await chooseTransfer(target, file);
  const dialog = target.getByRole("dialog", { name: "Import book transfer" });
  await expect(dialog).toContainText("1 picture not included");
  await dialog.getByRole("button", { name: "Import book" }).click();
  await expect(prose(target)).toBeVisible();
}

for (const template of TEMPLATES) {
  test(
    `release journey from the ${template.label} survives backup, transfer and replacement across browsers`,
    { tag: "@release" },
    async ({ page, playwright, browserName }) => {
      test.setTimeout(600_000);
      await startFromTemplate(page, template.label);
      await expect(
        page.getByLabel("Current chapter").locator("option"),
      ).toHaveCount(template.chapters);
      await writeFormattedProse(page);
      await addNotes(page);
      await addPictureWithNote(page);
      await setWritingPreferences(page);
      await organizeChapters(page);
      await reviseGoal(page);
      await brainstorm(page);
      await expect(page.getByRole("status")).toHaveText("Saved");
      const source = await storedBook(page);
      const sourceAssets = await storedAssets(page);
      expect(source.book.trash).toHaveLength(1);
      expect(source.book.ideaBoard.cards).toHaveLength(2);
      expect(source.book.mindMaps.maps).toHaveLength(1);

      const backup = await downloadFullBackup(page);
      const json = await exportTransfer(page);
      expect(json.buffer.toString("utf8")).not.toMatch(
        /data:image|base64|blob:/,
      );

      await expectReaderPrivate(page);
      const fixed = await expectFixedPagesConsistent(page, source);
      await expectProgressPages(page, fixed.pages);

      // Exporting and reading never change the source book or its pictures.
      expect(await storedBook(page)).toEqual(source);
      expect(await storedAssets(page)).toEqual(sourceAssets);

      await inOtherBrowser({ playwright, browserName }, async (target) => {
        await restoreBackup(target, backup);
        await target
          .getByLabel("Current chapter")
          .selectOption({ label: "Chapter 1" });
        await expectPicturesLoaded(target, 1);
        expect((await storedBook(target)).book).toEqual(source.book);
        expect(await storedAssets(target)).toEqual(sourceAssets);
      });
      await inOtherBrowser({ playwright, browserName }, async (target) => {
        await importTransfer(target, json);
        const imported = await storedBook(target);
        expect(withoutPictureFiles(imported.book)).toEqual(
          withoutPictureFiles(source.book),
        );
        expect(imported.book.activity).toEqual(source.book.activity);
        expect(await storedAssets(target)).toEqual([]);
        // Imported passage and picture note anchors still resolve.
        // Playwright's Firefox crashes on getByLabel(...).locator("option") here;
        // the role query reads the same options (see docs/reviews/ticket-28.md).
        const notes = target.getByRole("combobox", {
          name: "Chapter notes",
          exact: true,
        });
        await target
          .getByLabel("Current chapter")
          .selectOption({ label: "Chapter 1" });
        const options = await notes.locator("option").allTextContents();
        expect(options).toContain("Untitled note — passage");
        expect(options).toContain("Untitled note — picture");
        expect(options.filter((text) => text.includes("detached"))).toEqual([]);
        await notes.selectOption({ label: "Untitled note — passage" });
        await expect(
          target
            .getByRole("region", { name: "Note attachment" })
            .locator("blockquote"),
        ).toHaveText("roofs");
        await expect(target.locator("figure .picture-omitted")).toContainText(
          "not included in the book transfer",
        );
      });

      // Verified replacement keeps the release book recoverable.
      await page.goto("/writing.html");
      await takeControlIfNeeded(page);
      await checkFullBackup(page);
      const region = replacement(page);
      await expect(region.getByText(/Backup checked/)).toBeVisible();
      await region
        .getByLabel("New book title", { exact: true })
        .fill("Next book");
      await region.getByRole("button", { name: "Review new book" }).click();
      await page
        .getByRole("dialog", { name: "Start the new book?" })
        .getByRole("button", { name: "Start new book" })
        .click();
      await expect(page.locator("#book-title")).toHaveValue("Next book");
      await expect(
        page
          .getByRole("button", { name: /^Restore whole book: Release book/ })
          .first(),
      ).toBeVisible();
    },
  );
}
