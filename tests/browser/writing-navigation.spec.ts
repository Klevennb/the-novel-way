import { test, expect } from "./fixtures";

test("browser unload warnings retain failed drafts when the author cancels leaving", async ({
  page,
}) => {
  await page.goto("/writing.html");
  await page.getByRole("button", { name: "Create book" }).click();
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (
      ...args: Parameters<IDBObjectStore["put"]>
    ) {
      if (this.name === "books")
        throw new DOMException("Storage full", "QuotaExceededError");
      return original.apply(this, args);
    };
  });
  await page
    .getByRole("textbox", { name: "Chapter text", exact: true })
    .fill("Keep on canceled unload");
  await expect(page.getByRole("status")).toHaveText("Save failed");
  const prompted = page.waitForEvent("dialog", { timeout: 10000 });
  const reloading = page.evaluate(() => {
    location.reload();
  });
  const dialog = await prompted;
  expect(dialog.type()).toBe("beforeunload");
  await dialog.dismiss();
  await reloading;
  await expect(
    page.getByRole("textbox", { name: "Chapter text", exact: true }),
  ).toHaveValue("Keep on canceled unload");
});

test("choosing stay cancels an earlier save-and-continue navigation request", async ({
  page,
}) => {
  await page.goto("/writing.html");
  await page.getByRole("button", { name: "Create book" }).click();
  await page.evaluate(async () => {
    const path = "/src/platform/browser/writing-repository.ts";
    const {
      BrowserWritingRepository,
    }: typeof import("../../src/platform/browser/writing-repository") =
      await import(path);
    const original = BrowserWritingRepository.prototype.save;
    BrowserWritingRepository.prototype.save = async function (...args) {
      await new Promise<void>((resolve) =>
        window.addEventListener("release-save", () => resolve(), {
          once: true,
        }),
      );
      return original.apply(this, args);
    };
  });
  await page
    .getByRole("textbox", { name: "Chapter text", exact: true })
    .fill("Stay while saving");
  await expect(page.getByRole("status")).toHaveText("Saving…");
  await page.getByRole("link", { name: "Open experiments" }).click();
  await page.getByRole("button", { name: "Save and continue" }).click();
  await page.getByRole("button", { name: "Stay here" }).click();
  await page.evaluate(() => window.dispatchEvent(new Event("release-save")));
  await expect(page.getByRole("status")).toHaveText("Saved");
  await expect(page).toHaveURL(/writing\.html$/);
});
