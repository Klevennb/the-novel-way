import { test as base, expect } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

export const test = base.extend<{ browserCoverage: void }>({
  browserCoverage: [
    async ({ page, browserName }, use, testInfo) => {
      const enabled =
        browserName === "chromium" &&
        process.env.BROWSER_COVERAGE === "1" &&
        !testInfo.tags.includes("@stress");
      if (enabled)
        await page.coverage.startJSCoverage({ resetOnNavigation: false });
      await use();
      if (enabled && !page.isClosed()) {
        const coverage = await page.coverage.stopJSCoverage();
        const path = testInfo.outputPath("browser-coverage.json");
        await mkdir(dirname(path), { recursive: true });
        await writeFile(
          path,
          JSON.stringify(coverage.filter((entry) => /\/src\//.test(entry.url))),
        );
      }
    },
    { auto: true },
  ],
});
export { expect };
