import { test, expect } from "./fixtures";

test("a paragraph crossing a page boundary retains every word and avoids single-line fragments and clipping", async ({
  page,
}) => {
  await page.goto("/experiments.html");
  const result = await page.evaluate(async () => {
    const fixture = await window.experiments.printFixture(0);
    const artifact = await window.experiments.generatePdf({
      ...fixture,
      layout: {
        ...fixture.layout,
        frontMatter: { titlePage: false, contents: false },
      },
      pictures: [],
      manuscript: {
        title: fixture.manuscript.title,
        chapters: [
          {
            id: "boundary",
            title: "Boundary",
            blocks: [
              {
                id: "prose",
                kind: "paragraph",
                runs: [{ text: Array(415).fill("prose").join(" "), marks: [] }],
              },
            ],
          },
        ],
      },
    });
    const reader = await window.experiments.openPdf(artifact.bytes);
    try {
      const pages = [];
      for (let index = 1; index <= reader.document.numPages; index++) {
        const page = await reader.document.getPage(index);
        const content = await page.getTextContent();
        const lines = content.items.flatMap((item) =>
          "str" in item && item.str.includes("prose") ? [item] : [],
        );
        pages.push({
          lines: new Set(lines.map((line) => line.transform[5])).size,
          words: lines.reduce(
            (count, line) => count + (line.str.match(/prose/g)?.length ?? 0),
            0,
          ),
          insideMargins: lines.every(
            (line) =>
              line.transform[4] >= 53.9 &&
              line.transform[4] + line.width <= 378.1 &&
              line.transform[5] >= 53.9 &&
              line.transform[5] + line.height <= 594.1,
          ),
        });
      }
      return pages;
    } finally {
      await reader.close();
    }
  });
  expect(result.length).toBeGreaterThan(1);
  expect(result.reduce((total, page) => total + page.words, 0)).toBe(415);
  for (const page of result) {
    expect(page.lines).toBeGreaterThanOrEqual(2);
    expect(page.insideMargins).toBe(true);
  }
});

test("print input rejects author-only data instead of silently accepting it", async ({
  page,
}) => {
  await page.goto("/experiments.html");
  const error = await page.evaluate(async () => {
    try {
      await window.experiments.generatePdf({
        ...(await window.experiments.printFixture(0)),
        notes: [{ body: "PRIVATE" }],
      });
      return "";
    } catch (error) {
      return String(error);
    }
  });
  expect(error).toContain("Unrecognized key");
});
