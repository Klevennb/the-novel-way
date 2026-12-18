import { test, expect } from "./fixtures";

for (const words of [50_000, 150_000]) {
  test(
    `generates and inspects an illustrated ${words}-word book without blocking the main thread`,
    { tag: "@stress" },
    async ({ page }, testInfo) => {
      test.setTimeout(300_000);
      await page.goto("/experiments.html");
      const result = await page.evaluate(async (words) => {
        let beats = 0;
        const timer = setInterval(() => beats++, 20);
        const before = performance.memory?.usedJSHeapSize ?? null;
        try {
          const fixture = await window.experiments.printFixture(words);
          const artifact = await window.experiments.generatePdf(fixture);
          const text = artifact.diagnostics?.text ?? "";
          return {
            bodyWords: words,
            beats,
            before,
            after: performance.memory?.usedJSHeapSize ?? null,
            pages: artifact.totalPages,
            front: artifact.frontMatterPages,
            chapters: artifact.chapters,
            elapsedMs: artifact.elapsedMs,
            bytes: artifact.bytes.byteLength,
            passes: artifact.passes,
            tagged: artifact.diagnostics?.tagged,
            links: artifact.diagnostics?.contentLinks,
            mixed: text.includes("Ελληνικά") && text.includes("Привет"),
            privateLeak: text.includes("PRIVATE"),
            finalChapter: text.includes("An empty chapter"),
          };
        } finally {
          clearInterval(timer);
        }
      }, words);
      expect(result.pages).toBeGreaterThan(words / 1000);
      expect(result.beats).toBeGreaterThan(5);
      expect(result.mixed).toBe(true);
      expect(result.privateLeak).toBe(false);
      expect(result.finalChapter).toBe(true);
      expect(
        result.chapters.reduce(
          (sum, chapter) => sum + chapter.end - chapter.start + 1,
          result.front,
        ),
      ).toBe(result.pages);
      expect(result.links).toBeGreaterThanOrEqual(9);
      await testInfo.attach(`measurements-${words}`, {
        body: JSON.stringify(
          { browser: testInfo.project.name, ...result },
          null,
          2,
        ),
        contentType: "application/json",
      });
      console.log(
        JSON.stringify({ browser: testInfo.project.name, ...result }),
      );
    },
  );
}

test(
  "cancelling generation releases the worker and a subsequent print succeeds",
  { tag: "@stress" },
  async ({ page }) => {
    await page.goto("/experiments.html");
    const result = await page.evaluate(async () => {
      const controller = new AbortController();
      const promise = window.experiments.generatePdf(
        await window.experiments.printFixture(150_000),
        { signal: controller.signal },
      );
      setTimeout(() => controller.abort(), 100);
      let error = "";
      try {
        await promise;
      } catch (failure) {
        error = failure instanceof Error ? failure.name : String(failure);
      }
      const next = await window.experiments.generateFixture(100);
      return { error, pages: next.totalPages };
    });
    expect(result.error).toBe("AbortError");
    expect(result.pages).toBeGreaterThan(0);
  },
);
