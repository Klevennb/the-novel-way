import { test, expect } from "./fixtures";

test("unsupported glyphs stop printing instead of silently rendering missing characters", async ({
  page,
}) => {
  await page.goto("/");
  const error = await page.evaluate(async () => {
    try {
      await window.experiments.generatePdf({
        ...window.experiments.printFixture(0),
        title: "Missing glyph 🌱",
      });
      return "";
    } catch (error) {
      return String(error);
    }
  });
  expect(error).toContain("no glyph for U+1F331");
});

test("many long contents entries converge and each destination resolves to its actual page", async ({
  page,
}) => {
  await page.goto("/");
  const result = await page.evaluate(async () => {
    const book = window.experiments.printFixture(0);
    book.chapters = Array.from({ length: 40 }, (_, index) => ({
      id: `long-${index}`,
      title: `Chapter ${index + 1}: the traveller returns to the harbour and discovers a letter from a forgotten friend beyond the distant hills`,
      document: { version: 1, blocks: [] },
    }));
    const artifact = await window.experiments.generatePdf(book);
    return {
      pages: artifact.totalPages,
      front: artifact.frontMatterPages,
      chapters: artifact.chapters,
      passes: artifact.passes,
      links: artifact.contentLinks,
    };
  });
  expect(result.front).toBeGreaterThan(2);
  expect(result.chapters).toHaveLength(40);
  expect(result.chapters[0]?.start).toBe(result.front + 1);
  expect(result.chapters.at(-1)?.end).toBe(result.pages);
  expect(result.links).toBeGreaterThanOrEqual(40);
  expect(result.passes).toBeLessThanOrEqual(3);
});

test("front matter can be omitted without forcing blank chapter-start pages", async ({
  page,
}) => {
  await page.goto("/");
  const result = await page.evaluate(async () => {
    const artifact = await window.experiments.generatePdf({
      ...window.experiments.printFixture(0),
      titlePage: false,
      contents: false,
    });
    return {
      front: artifact.frontMatterPages,
      first: artifact.chapters[0]?.start,
      passes: artifact.passes,
    };
  });
  expect(result).toEqual({ front: 0, first: 1, passes: 1 });
});
