import { test, expect } from "./fixtures";

test("wrapped title lines do not overlap in the generated PDF", async ({
  page,
}) => {
  await page.goto("/experiments.html");
  const spacing = await page.evaluate(async () => {
    const fixture = await window.experiments.printFixture(0);
    fixture.manuscript.title =
      "The Lantern and the Harbour beyond the Northern Lights";
    const artifact = await window.experiments.generatePdf(fixture);
    const reader = await window.experiments.openPdf(artifact.bytes);
    try {
      const page = await reader.document.getPage(1);
      const content = await page.getTextContent();
      const lines = content.items
        .filter((item) => "str" in item && item.str.trim())
        .map((item) => {
          if (!("str" in item)) throw new Error("Missing text item");
          return { y: item.transform[5], height: item.height };
        });
      const first = lines[0];
      const second = lines.find((line) => line.y !== first?.y);
      if (!first || !second) throw new Error("Fixture title must wrap");
      return { distance: Math.abs(first.y - second.y), height: first.height };
    } finally {
      await reader.close();
    }
  });
  expect(spacing.distance).toBeGreaterThanOrEqual(spacing.height);
});

test("fixed page numbers remain finite through a long chapter", async ({
  page,
}) => {
  await page.goto("/experiments.html");
  const result = await page.evaluate(async () => {
    const fixture = await window.experiments.printFixture(40_000);
    const chapter = fixture.manuscript.chapters[0];
    if (!chapter) throw new Error("Fixture chapter missing");
    chapter.blocks = chapter.blocks.filter(
      (block) => block.kind === "paragraph",
    );
    const artifact = await window.experiments.generatePdf({
      ...fixture,
      manuscript: { ...fixture.manuscript, chapters: [chapter] },
      pictures: [],
      layout: {
        ...fixture.layout,
        frontMatter: { titlePage: false, contents: false },
      },
    });
    const reader = await window.experiments.openPdf(artifact.bytes);
    try {
      const footers: string[] = [];
      for (let number = 1; number <= reader.document.numPages; number++) {
        const page = await reader.document.getPage(number);
        const text = await page.getTextContent();
        footers.push(
          text.items
            .filter((item) => "str" in item && item.transform[5] < 54)
            .map((item) => ("str" in item ? item.str : ""))
            .join(""),
        );
      }
      return { pages: artifact.totalPages, footers };
    } finally {
      await reader.close();
    }
  });
  expect(result.pages).toBeGreaterThan(10);
  expect(result.footers).toEqual(
    Array.from({ length: result.pages }, (_, index) => String(index + 1)),
  );
});
