import { test, expect } from "./fixtures";
import { readFile } from "node:fs/promises";

test("missed notifications still refresh read-only tabs from authoritative storage", async ({
  page,
  context,
}) => {
  await context.addInitScript(() =>
    Object.defineProperty(window, "BroadcastChannel", { value: undefined }),
  );
  await page.goto("/writing.html");
  await page.getByRole("button", { name: "Create book" }).click();
  const second = await context.newPage();
  await second.goto("/writing.html");
  await expect(
    second.getByRole("textbox", { name: "Chapter text", exact: true }),
  ).not.toBeEditable();
  await page
    .getByRole("textbox", { name: "Chapter text", exact: true })
    .fill("Polled revision");
  await expect(page.getByRole("status")).toHaveText("Saved");
  await expect(
    second.getByRole("textbox", { name: "Chapter text", exact: true }),
  ).toHaveText("Polled revision");
  await second.close();
});

test("takeover preserves a failed draft beside committed content with explicit recovery", async ({
  page,
  context,
}) => {
  await page.goto("/writing.html");
  await page.getByRole("button", { name: "Create book" }).click();
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (
      ...args: Parameters<IDBObjectStore["put"]>
    ) {
      if (this.name === "books")
        throw new DOMException("No space", "QuotaExceededError");
      return original.apply(this, args);
    };
  });
  await page
    .getByRole("textbox", { name: "Chapter text", exact: true })
    .fill("Losing irreplaceable draft");
  await expect(page.getByRole("status")).toHaveText("Save failed");
  const second = await context.newPage();
  await second.goto("/writing.html");
  await second
    .getByRole("button", { name: "Take editing control", exact: true })
    .click();
  await second
    .getByRole("button", { name: "Take control", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Your draft needs recovery" }),
  ).toBeFocused();
  await second
    .getByRole("textbox", { name: "Chapter text", exact: true })
    .fill("New owner committed prose");
  await expect(second.getByRole("status")).toHaveText("Saved");
  await expect(
    page.getByRole("textbox", { name: "Committed chapter", exact: true }),
  ).toHaveValue("New owner committed prose");
  await expect(
    page.getByRole("textbox", { name: "Your unsaved draft", exact: true }),
  ).toHaveValue("Losing irreplaceable draft");
  const downloading = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download draft and use saved version" })
    .click();
  const path = await (await downloading).path();
  if (!path) throw new Error("Missing draft recovery");
  const recovered = await readFile(path, "utf8");
  expect(recovered).toContain("Losing irreplaceable draft");
  expect(recovered).toContain("New owner committed prose");
  expect(recovered).not.toContain("generation");
  await expect(
    page.getByRole("textbox", { name: "Chapter text", exact: true }),
  ).toHaveText("New owner committed prose");
  await expect(
    page.getByRole("button", { name: "Take editing control", exact: true }),
  ).toBeFocused();
  await second.close();
});

test("navigation during a save waits for its commit before leaving", async ({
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
    .fill("Saving navigation draft");
  await expect(page.getByRole("status")).toHaveText("Saving…");
  await page.getByRole("link", { name: "Open experiments" }).click();
  await page.getByRole("button", { name: "Save and continue" }).click();
  await expect(page).toHaveURL(/writing\.html$/);
  await page.evaluate(() => window.dispatchEvent(new Event("release-save")));
  await expect(page).toHaveURL(/\/$/);
  await page.goto("/writing.html");
  await expect(
    page.getByRole("textbox", { name: "Chapter text", exact: true }),
  ).toHaveText("Saving navigation draft");
});

test("editor rendering failures leave navigation and recovery reachable", async ({
  page,
}) => {
  await page.goto("/writing.html");
  await page.getByRole("button", { name: "Create book" }).click();
  await expect(
    page.getByRole("textbox", { name: "Chapter text", exact: true }),
  ).toBeVisible();
  await page.evaluate(() => {
    const descriptor = Object.getOwnPropertyDescriptor(
      Node.prototype,
      "textContent",
    );
    if (!descriptor?.set) throw new Error("Missing native text setter");
    const original = descriptor.set;
    Object.defineProperty(Node.prototype, "textContent", {
      ...descriptor,
      set(value: string) {
        if (this instanceof HTMLElement && this.id === "word-count") {
          Object.defineProperty(Node.prototype, "textContent", descriptor);
          throw new Error("Injected rendering failure");
        }
        original.call(this, value);
      },
    });
  });
  await page
    .getByRole("textbox", { name: "Chapter text", exact: true })
    .fill("Draft survives rendering failure");
  await expect(
    page.getByRole("heading", { name: "The editor could not be displayed" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Download recovery copy", exact: true }),
  ).toBeFocused();
  const downloading = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download recovery copy", exact: true })
    .click();
  const path = await (await downloading).path();
  if (!path) throw new Error("Missing recovery download");
  expect(await readFile(path, "utf8")).toContain(
    "Draft survives rendering failure",
  );
  await expect(
    page.getByRole("link", { name: "Open experiments" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Retry editor" }).click();
  await expect(
    page.getByRole("textbox", { name: "Chapter text", exact: true }),
  ).toHaveText("Draft survives rendering failure");
});

test("additional tabs are read-only, refresh committed text, and take control explicitly", async ({
  page,
  context,
}) => {
  await page.goto("/writing.html");
  await page.getByRole("button", { name: "Create book" }).click();
  const second = await context.newPage();
  await second.goto("/writing.html");
  await expect(
    second.getByRole("textbox", { name: "Chapter text", exact: true }),
  ).toHaveAttribute("aria-readonly", "true");
  await page
    .getByRole("textbox", { name: "Chapter text", exact: true })
    .fill("Shared committed prose");
  await expect(page.getByRole("status")).toHaveText("Saved");
  await expect(
    second.getByRole("textbox", { name: "Chapter text", exact: true }),
  ).toHaveText("Shared committed prose");
  await second
    .getByRole("button", { name: "Take editing control", exact: true })
    .click();
  await expect(
    second.getByRole("button", { name: "Cancel", exact: true }),
  ).toBeFocused();
  await second
    .getByRole("button", { name: "Take control", exact: true })
    .click();
  await expect(
    second.getByRole("textbox", { name: "Chapter text", exact: true }),
  ).toBeEditable();
  await expect(
    page.getByRole("textbox", { name: "Chapter text", exact: true }),
  ).not.toBeEditable();
  await second.close();
});

test("internal navigation keeps unsaved writing until stay, save or recovery is chosen", async ({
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
    .fill("Unsaved navigation draft");
  await expect(page.getByRole("status")).toHaveText("Save failed");
  await page.getByRole("link", { name: "Open experiments" }).click();
  await expect(page.getByRole("button", { name: "Stay here" })).toBeFocused();
  await page.getByRole("button", { name: "Save and continue" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "Stay here" }).click();
  await expect(
    page.getByRole("link", { name: "Open experiments" }),
  ).toBeFocused();
  await expect(
    page.getByRole("textbox", { name: "Chapter text", exact: true }),
  ).toHaveText("Unsaved navigation draft");
  await page.getByRole("link", { name: "Open experiments" }).click();
  const downloading = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download draft and continue" })
    .click();
  await downloading;
  await expect(page).toHaveURL(/\/$/);
});
