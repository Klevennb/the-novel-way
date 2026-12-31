import { pauseNextSave } from "./pause-save";
import { breakBookSaves } from "./storage-failure";
import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";
import { readFile } from "node:fs/promises";

test("missed notifications still refresh read-only tabs from authoritative storage", async ({
  page,
  context,
}) => {
  await context.addInitScript(() =>
    Object.defineProperty(window, "BroadcastChannel", { value: undefined }),
  );
  await openBook(page);
  await page.getByRole("button", { name: "Create book" }).click();
  const second = await context.newPage();
  await openBook(second);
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
  await openBook(page);
  await page.getByRole("button", { name: "Create book" }).click();
  await breakBookSaves(page);
  await page
    .getByRole("textbox", { name: "Chapter text", exact: true })
    .fill("Losing irreplaceable draft");
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Keep this too.");
  const draftText = "Losing irreplaceable draft\nKeep this too.";
  await expect(page.getByRole("status")).toHaveText("Save failed");
  const second = await context.newPage();
  await openBook(second);
  await second
    .getByRole("button", { name: "Take editing control", exact: true })
    .click();
  await second
    .getByRole("button", { name: "Write in this tab", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Your draft needs recovery" }),
  ).toBeFocused();
  await second
    .getByRole("textbox", { name: "Chapter text", exact: true })
    .fill("New owner committed prose");
  await expect(second.getByRole("status")).toHaveText("Saved");
  const saved = page.getByRole("region", {
    name: "Committed chapter",
    exact: true,
  });
  const draft = page.getByRole("region", {
    name: "Your unsaved draft",
    exact: true,
  });
  await expect(saved).toHaveText("New owner committed prose");
  await expect(draft).toHaveText(draftText);
  const lineBreak = draft.locator("ins .changed-break");
  await expect(lineBreak).toHaveCount(1);
  expect(
    await lineBreak.evaluate(
      (node) => getComputedStyle(node, "::before").content,
    ),
  ).toContain("¶");
  await expect(saved.locator("del").first()).toContainText("New");
  await expect(draft.locator("ins").first()).toContainText("Losing");
  // Exercise denied and allowed writes without touching the system clipboard.
  const clipboard = await page.evaluateHandle(() => {
    const writes: string[] = [];
    let denied = true;
    Object.defineProperty(navigator, "clipboard", {
      value: {
        async writeText(text: string) {
          if (denied) {
            denied = false;
            throw new DOMException("Denied", "NotAllowedError");
          }
          writes.push(text);
        },
      },
    });
    return writes;
  });
  const copy = page.getByRole("button", { name: "Copy my draft" });
  await copy.click();
  await expect(page.getByText(/Copy the selected draft/)).toBeVisible();
  // Firefox on Windows uses CRLF for selected text. The clipboard API
  // below still receives the exact canonical chapter text.
  const selected = await page.evaluate(() => window.getSelection()?.toString());
  expect(selected?.replaceAll("\r\n", "\n")).toBe(draftText);
  await copy.click();
  await expect(page.getByText("Draft copied.")).toBeVisible();
  expect(await clipboard.jsonValue()).toEqual([draftText]);
  await expect(draft).toHaveText(draftText);
  await expect(saved).toHaveText("New owner committed prose");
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
  await openBook(page);
  await page.getByRole("button", { name: "Create book" }).click();
  const save = await pauseNextSave(page);
  await page
    .getByRole("textbox", { name: "Chapter text", exact: true })
    .fill("Saving navigation draft");
  await save.expectPaused();
  await page.getByRole("link", { name: "Bookshelf" }).click();
  await expect(page.locator("#save-status")).toHaveText("Saving…");
  await expect(page).toHaveURL(/writing\.html\?entry=[^#]+$/);
  await save.resume();
  await expect(page).toHaveURL(/\/$/);
  await openBook(page);
  await expect(
    page.getByRole("textbox", { name: "Chapter text", exact: true }),
  ).toHaveText("Saving navigation draft");
});

test("editor rendering failures leave navigation and recovery reachable", async ({
  page,
}) => {
  await openBook(page);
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
  await expect(page.getByRole("link", { name: "Bookshelf" })).toBeVisible();
  await page.getByRole("button", { name: "Retry editor" }).click();
  await expect(
    page.getByRole("textbox", { name: "Chapter text", exact: true }),
  ).toHaveText("Draft survives rendering failure");
});

test("additional tabs are read-only, refresh committed text, and take control explicitly", async ({
  page,
  context,
}) => {
  await openBook(page);
  await page.getByRole("button", { name: "Create book" }).click();
  const second = await context.newPage();
  await openBook(second);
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
    .getByRole("button", { name: "Write in this tab", exact: true })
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
  await openBook(page);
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
  await page.getByRole("link", { name: "Bookshelf" }).click();
  await expect(page.getByRole("button", { name: "Stay here" })).toBeFocused();
  await page.getByRole("button", { name: "Save and continue" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "Stay here" }).click();
  await expect(page.getByRole("link", { name: "Bookshelf" })).toBeFocused();
  await expect(
    page.getByRole("textbox", { name: "Chapter text", exact: true }),
  ).toHaveText("Unsaved navigation draft");
  await page.getByRole("link", { name: "Bookshelf" }).click();
  const downloading = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download draft and continue" })
    .click();
  await downloading;
  await expect(page).toHaveURL(/\/$/);
});
