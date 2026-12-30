import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";
import { readFile } from "node:fs/promises";

test("keyboard notes editing saves beside prose and survives reopening, removal and undo", async ({
  page,
}) => {
  await openBook(page);
  await page.getByRole("button", { name: "Create book" }).click();
  await page
    .getByRole("textbox", { name: "Chapter text", exact: true })
    .fill("Three manuscript words");
  await expect(page.getByRole("status")).toHaveText("Saved");
  await expect(
    page.getByText("No chapter notes yet.", { exact: true }),
  ).toBeVisible();
  const add = page.getByRole("button", { name: "Add chapter note" });
  await add.focus();
  await page.keyboard.press("Enter");
  const title = page.getByRole("textbox", {
    name: "Note title (optional)",
    exact: true,
  });
  const body = page.getByRole("textbox", { name: "Note text", exact: true });
  await expect(title).toBeFocused();
  await title.fill("Private café 星");
  await page.keyboard.press("Tab");
  await expect(body).toBeFocused();
  await body.fill("Only the author sees this.\nA second line.");
  await expect(page.getByRole("status")).toHaveText("Saved");
  await expect(page.getByText("3 words", { exact: true })).toBeVisible();
  await page.reload();
  await expect(title).toHaveValue("Private café 星");
  await expect(body).toHaveValue("Only the author sees this.\nA second line.");
  if (!(await body.isEditable())) {
    await page
      .getByRole("button", { name: "Take editing control", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Take control", exact: true })
      .click();
  }
  await body.fill("A revised private note.");
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.getByRole("button", { name: "Remove note", exact: true }).click();
  await expect(
    page.getByText("No chapter notes yet.", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Undo last note removal" }).click();
  await expect(body).toHaveValue("A revised private note.");
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.getByRole("button", { name: "Remove note", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.reload();
  await expect(
    page.getByText("No chapter notes yet.", { exact: true }),
  ).toBeVisible();
});

test("multiple optional-title notes keep separate text and display author input as plain text", async ({
  page,
}) => {
  await openBook(page);
  await page.getByRole("button", { name: "Create book" }).click();
  const add = page.getByRole("button", { name: "Add chapter note" });
  const title = page.getByRole("textbox", {
    name: "Note title (optional)",
    exact: true,
  });
  const body = page.getByRole("textbox", { name: "Note text", exact: true });
  await add.click();
  await title.fill('<img src="x" onerror="alert(1)">');
  await body.fill("First private text");
  await add.click();
  await body.fill("Untitled second note");
  await expect(title).toHaveValue("");
  await page
    .getByRole("combobox", { name: "Chapter notes", exact: true })
    .selectOption({ label: '<img src="x" onerror="alert(1)">' });
  await expect(body).toHaveValue("First private text");
  await expect(page.locator("#notes-region img")).toHaveCount(0);
  await page.getByRole("button", { name: "Remove note", exact: true }).click();
  await expect(body).toHaveValue("Untitled second note");
  await page.getByRole("button", { name: "Undo last note removal" }).click();
  await expect(body).toHaveValue("First private text");
  await expect(page.getByRole("status")).toHaveText("Saved");
});

test("failed notes retain new edits for recovery, retry and guarded navigation", async ({
  page,
}) => {
  await openBook(page);
  await page.getByRole("button", { name: "Create book" }).click();
  await page.getByRole("button", { name: "Add chapter note" }).click();
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (
      ...args: Parameters<IDBObjectStore["put"]>
    ) {
      // Saves keep failing until the test repairs storage, so the automatic
      // retry cannot save before the author's own Retry save.
      if (this.name === "books")
        throw new DOMException("No storage space", "QuotaExceededError");
      return original.apply(this, args);
    };
    (window as unknown as { restorePut: () => void }).restorePut = () => {
      IDBObjectStore.prototype.put = original;
    };
  });
  const body = page.getByRole("textbox", { name: "Note text", exact: true });
  await body.fill("A note that failed to save");
  await expect(page.getByRole("status")).toHaveText("Save failed");
  await body.fill("The newest private text after failure");
  await expect(page.getByText(/Notes are not saved/)).toBeVisible();
  const downloading = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download recovery copy", exact: true })
    .click();
  const path = await (await downloading).path();
  if (!path) throw new Error("Missing recovery download");
  expect(JSON.parse(await readFile(path, "utf8")).book.notes[0].body).toBe(
    "The newest private text after failure",
  );
  await page.getByRole("link", { name: "Bookshelf" }).click();
  await expect(
    page.getByRole("dialog", { name: "Keep your writing before leaving" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Stay here" }).click();
  const retry = page.getByRole("button", { name: "Retry save", exact: true });
  await expect(retry).toBeVisible();
  // Repair storage and press Retry save in one step, so the automatic retry
  // cannot save in between and take Retry save away.
  await page.evaluate(() => {
    (window as unknown as { restorePut: () => void }).restorePut();
    document.querySelector<HTMLButtonElement>("#retry")?.click();
  });
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.reload();
  await expect(body).toHaveValue("The newest private text after failure");
});

test("a secondary tab reads notes and takeover preserves a losing private draft", async ({
  page,
  context,
}) => {
  await openBook(page);
  await page.getByRole("button", { name: "Create book" }).click();
  await page.getByRole("button", { name: "Add chapter note" }).click();
  const body = page.getByRole("textbox", { name: "Note text", exact: true });
  await body.fill("Committed note");
  await expect(page.getByRole("status")).toHaveText("Saved");
  const second = await context.newPage();
  await openBook(second);
  await expect(
    second.getByRole("textbox", { name: "Note text", exact: true }),
  ).toHaveValue("Committed note");
  await expect(
    second.getByRole("button", { name: "Add chapter note" }),
  ).toBeDisabled();
  await page.clock.install();
  // The clock keeps ticking until Firefox receives the pause command.
  await page.clock.pauseAt(Date.now() + 5_000);
  await body.fill("A losing private draft");
  await second
    .getByRole("button", { name: "Take editing control", exact: true })
    .click();
  await second
    .getByRole("button", { name: "Take control", exact: true })
    .click();
  await page.getByRole("button", { name: "Check for changes" }).click();
  await expect(body).not.toBeEditable();
  await expect(body).toHaveValue("A losing private draft");
  await second
    .getByRole("textbox", { name: "Note text", exact: true })
    .fill("The new owner's saved note");
  await page.clock.runFor(400);
  await expect(second.getByRole("status")).toHaveText("Saved");
  const downloading = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download recovery copy", exact: true })
    .click();
  const path = await (await downloading).path();
  if (!path) throw new Error("Missing recovery download");
  expect(JSON.parse(await readFile(path, "utf8")).book.notes[0].body).toBe(
    "A losing private draft",
  );
  await second.close();
});
