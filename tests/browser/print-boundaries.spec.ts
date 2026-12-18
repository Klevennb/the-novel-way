import { test, expect } from "./fixtures";

for (const damage of [
  "corrupt",
  "mislabeled",
  "wrong dimensions",
  "changed bytes",
] as const) {
  test(`${damage} picture bytes reject generation instead of silently omitting or distorting the picture`, async ({
    page,
  }) => {
    await page.goto("/experiments.html");
    const error = await page.evaluate(async (damage) => {
      const fixture = await window.experiments.printFixture(0);
      const asset = fixture.pictures[0];
      if (!asset) throw new Error("Missing fixture asset");
      const replace = async (bytes: Uint8Array<ArrayBuffer>) => {
        asset.bytes = bytes;
        asset.sha256 = await window.experiments.sha256(bytes);
      };
      if (damage === "corrupt")
        await replace(new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 98]));
      else if (damage === "wrong dimensions") asset.width++;
      else if (damage === "changed bytes") asset.bytes = asset.bytes.slice(1);
      else {
        const canvas = document.createElement("canvas");
        canvas.width = asset.width;
        canvas.height = asset.height;
        const encoded = canvas.toDataURL("image/jpeg").split(",")[1] ?? "";
        await replace(
          Uint8Array.from(atob(encoded), (character) =>
            character.charCodeAt(0),
          ),
        );
      }
      try {
        await window.experiments.generatePdf(fixture);
        return "";
      } catch (error) {
        return String(error);
      }
    }, damage);
    expect(error).toContain(
      damage === "wrong dimensions"
        ? "dimensions do not match"
        : damage === "changed bytes"
          ? "does not match its stored hash"
          : "Picture tall cannot be decoded",
    );
  });
}

test("unsupported glyphs stop printing instead of silently rendering missing characters", async ({
  page,
}) => {
  await page.goto("/experiments.html");
  const error = await page.evaluate(async () => {
    try {
      const fixture = await window.experiments.printFixture(0);
      fixture.manuscript.title = "Missing glyph 🌱";
      await window.experiments.generatePdf(fixture);
      return "";
    } catch (error) {
      return String(error);
    }
  });
  expect(error).toContain("cannot draw U+1F331");
});

test("many long contents entries converge and each destination resolves to its actual page", async ({
  page,
}) => {
  await page.goto("/experiments.html");
  const result = await page.evaluate(async () => {
    const book = await window.experiments.printFixture(0);
    book.manuscript.chapters = Array.from({ length: 40 }, (_, index) => ({
      id: `long-${index}`,
      title: `Chapter ${index + 1}: the traveller returns to the harbour and discovers a letter from a forgotten friend beyond the distant hills`,
      blocks: [],
    }));
    book.pictures = [];
    const artifact = await window.experiments.generatePdf(book);
    return {
      pages: artifact.totalPages,
      front: artifact.frontMatterPages,
      chapters: artifact.chapters,
      passes: artifact.passes,
      links: artifact.diagnostics?.contentLinks,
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
  await page.goto("/experiments.html");
  const result = await page.evaluate(async () => {
    const fixture = await window.experiments.printFixture(0);
    const artifact = await window.experiments.generatePdf({
      ...fixture,
      layout: {
        ...fixture.layout,
        frontMatter: { titlePage: false, contents: false },
      },
    });
    return {
      front: artifact.frontMatterPages,
      first: artifact.chapters[0]?.start,
      passes: artifact.passes,
    };
  });
  expect(result).toEqual({ front: 0, first: 1, passes: 1 });
});
