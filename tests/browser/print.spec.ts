import { test, expect } from "./fixtures";
import { readFile } from "node:fs/promises";

test(
  "one local PDF supplies chapter destinations, page totals, text, and viewer bytes",
  { tag: "@smoke" },
  async ({ page }) => {
    await page.goto("/experiments.html");
    const result = await page.evaluate(async () => {
      const artifact = await window.experiments.generateFixture(1200);
      return {
        pages: artifact.totalPages,
        front: artifact.frontMatterPages,
        chapters: artifact.chapters,
        text: artifact.diagnostics?.text ?? "",
        passes: artifact.passes,
        bytes: artifact.bytes.byteLength,
      };
    });
    expect(result.pages).toBeGreaterThan(3);
    expect(result.front).toBe(2);
    expect(result.chapters[0]?.start).toBe(3);
    expect(
      result.chapters.reduce(
        (sum, chapter) => sum + chapter.end - chapter.start + 1,
        result.front,
      ),
    ).toBe(result.pages);
    expect(result.text).toContain("Café");
    expect(result.text).toContain("Ελληνικά");
    expect(result.text).toContain("Привет");
    expect(result.text).not.toContain("PRIVATE");
    expect(result.passes).toBeLessThanOrEqual(3);
    expect(result.bytes).toBeGreaterThan(1000);
  },
);

test("the PDF viewer exposes selectable text, contents links, and keyboard page controls", async ({
  page,
}, testInfo) => {
  await page.goto("/experiments.html");
  await page
    .getByRole("button", { name: "Generate sample PDF", exact: true })
    .click();
  await expect(page.locator("#pdf-status")).toContainText("Page 1 of");
  await expect(page.locator(".textLayer").first()).toContainText("Lantern");
  await page
    .locator('.page[data-page-number="1"]')
    .screenshot({ path: testInfo.outputPath("title-page.png") });
  await page
    .locator(".textLayer span")
    .filter({ hasText: "Lantern" })
    .first()
    .dblclick();
  expect(
    await page.evaluate(
      () => window.getSelection()?.toString().trim().length ?? 0,
    ),
  ).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Next page", exact: true }).focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#pdf-status")).toContainText("Page 2 of");
  await expect(page.locator(".annotationLayer a").first()).toBeVisible();
  await page
    .locator('.page[data-page-number="2"]')
    .screenshot({ path: testInfo.outputPath("contents-page.png") });
  await page.locator(".annotationLayer a").first().click();
  await expect(page.locator("#pdf-status")).toContainText("Page 3 of");
  await page
    .locator('.page[data-page-number="3"]')
    .screenshot({ path: testInfo.outputPath("chapter-page.png") });
  await page.getByRole("button", { name: "Next page", exact: true }).click();
  await expect(page.locator("#pdf-status")).toContainText("Page 4 of");
  await expect(
    page.locator(".textLayer").filter({ hasText: "tall picture" }),
  ).toBeVisible();
  await page
    .locator('.page[data-page-number="4"]')
    .screenshot({ path: testInfo.outputPath("picture-page.png") });
  const bytes = await page.evaluate(() =>
    Array.from(window.experiments.currentArtifact()?.bytes ?? []),
  );
  const viewerBytes = await page.evaluate(async () =>
    Array.from((await window.experiments.currentViewerBytes()) ?? []),
  );
  expect(viewerBytes).toEqual(bytes);
  const downloaded = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download PDF", exact: true }).click();
  const download = await downloaded;
  const path = await download.path();
  if (!path) throw new Error("Downloaded PDF is unavailable.");
  expect(await readFile(path)).toEqual(Buffer.from(bytes));
  await testInfo.attach("sample-pdf", {
    body: Buffer.from(bytes),
    contentType: "application/pdf",
  });
});
