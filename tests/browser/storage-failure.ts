import type { Page } from "@playwright/test";
import { expect } from "./fixtures";

type RepairableWindow = Window & { restorePut?: () => void };

/** Runs in the page: restores the real `put` saved by `breakBookSaves`. */
function restorePut() {
  const repair = (window as RepairableWindow).restorePut;
  if (!repair) throw new Error("Book saves were not broken");
  repair();
}

/**
 * Book saves fail until `repairBookSaves` or `retrySaveAfterRepair` runs.
 *
 * The failure lasts rather than hitting one save, because autosave saves
 * again on the next edit and retries on its own after five seconds. A
 * one-time failure would let either of those save before the test looks.
 */
export async function breakBookSaves(
  page: Page,
  errorName = "QuotaExceededError",
) {
  await page.evaluate((name) => {
    const original = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (
      ...args: Parameters<IDBObjectStore["put"]>
    ) {
      if (this.name === "books")
        throw new DOMException("Injected storage failure", name);
      return original.apply(this, args);
    };
    (window as RepairableWindow).restorePut = () => {
      IDBObjectStore.prototype.put = original;
    };
  }, errorName);
}

/** Lets book saves succeed again, leaving the next save to autosave. */
export async function repairBookSaves(page: Page) {
  await page.evaluate(restorePut);
}

/**
 * Repairs storage and presses Retry save in one step, so the automatic
 * retry cannot save in between and take Retry save away.
 */
export async function retrySaveAfterRepair(page: Page) {
  await expect(
    page.getByRole("button", { name: "Retry save", exact: true }),
  ).toBeVisible();
  await page.evaluate(() => {
    const repair = (window as RepairableWindow).restorePut;
    if (!repair) throw new Error("Book saves were not broken");
    repair();
    document.querySelector<HTMLButtonElement>("#retry")?.click();
  });
}
