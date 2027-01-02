import {
  test as base,
  expect,
  type Browser,
  type BrowserContext,
} from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

/** Where the writing page keeps this device's view choices. */
export const VIEW_CHOICES_KEY = "the-novel-way:writing-view";

/**
 * Book details starts closed on a new device and remembers the author's
 * choice. Most tests fill its fields, so every browser context starts as a
 * device where it was left open. A test that needs the real first visit
 * stores other view choices first (see writing-page-polish.spec.ts).
 */
async function startWithBookDetailsOpen(context: BrowserContext) {
  await context.addInitScript((key) => {
    if (localStorage.getItem(key) === null)
      localStorage.setItem(key, JSON.stringify({ bookDetails: true }));
  }, VIEW_CHOICES_KEY);
}

export const test = base.extend<
  { browserCoverage: void },
  { browser: Browser }
>({
  // Contexts a test makes for itself, such as a second device, start the same.
  browser: [
    async ({ browser }, use) => {
      const newContext = browser.newContext.bind(browser);
      browser.newContext = async (options) => {
        const context = await newContext(options);
        await startWithBookDetailsOpen(context);
        return context;
      };
      await use(browser);
    },
    { scope: "worker" },
  ],
  context: async ({ context }, use) => {
    await startWithBookDetailsOpen(context);
    await use(context);
  },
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
