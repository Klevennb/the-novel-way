import type { Page } from "@playwright/test";
import { expect } from "./fixtures";

/** Hold the next real repository save until the test has exercised the pending state. */
export async function pauseNextSave(page: Page) {
  await expect(
    page.getByRole("textbox", { name: "Chapter text", exact: true }),
  ).toBeEditable();
  await page.evaluate(async () => {
    const path = "/src/platform/browser/writing-repository.ts";
    const {
      BrowserWritingRepository,
    }: typeof import("../../src/platform/browser/writing-repository") =
      await import(path);
    const repository = BrowserWritingRepository.prototype;
    const save = repository.save;
    repository.save = async function (...args) {
      repository.save = save;
      await new Promise<void>((resolve) => {
        window.addEventListener("resume-save", () => resolve(), { once: true });
        document.body.dataset.savePaused = "yes";
      });
      try {
        return await save.apply(this, args);
      } catch (error) {
        document.body.dataset.rejected = "yes";
        throw error;
      }
    };
  });
  return {
    async expectPaused() {
      await expect(page.locator("body")).toHaveAttribute(
        "data-save-paused",
        "yes",
      );
      await expect(page.locator("#save-status")).toHaveText("Saving…");
    },
    async resume() {
      await page.evaluate(() => window.dispatchEvent(new Event("resume-save")));
    },
  };
}
