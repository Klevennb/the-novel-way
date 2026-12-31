import { REMOVE_CHAPTER } from "./chapter-helpers";
import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";
import { readFile } from "node:fs/promises";

test("downloaded backup restores across browsers on a fresh installation and preserves replacement history", async ({
  page,
  playwright,
  browserName,
}) => {
  await openBook(page);
  await page.getByLabel("Guided three-act outline", { exact: true }).check();
  await page.getByLabel("Author name (optional)").fill("Portable author");
  await page.getByLabel("Set a writing goal").check();
  await page.getByRole("button", { name: "Create book" }).click();
  await page.getByLabel("Current chapter").selectOption({ label: "Chapter 4" });
  await page
    .getByLabel("Chapter text", { exact: true })
    .fill("A portable fourth chapter.");
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.getByLabel("Current chapter").selectOption({ label: "Chapter 1" });
  await page
    .getByRole("textbox", { name: "Chapter text" })
    .fill("A portable chapter — café 星");
  await expect(page.getByRole("status")).toHaveText("Saved");

  await page
    .getByRole("textbox", { name: "Note title (optional)", exact: true })
    .fill("Private cross-browser title");
  await page
    .getByRole("textbox", { name: "Note text", exact: true })
    .fill("Portable private note — café 星");
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page
    .getByLabel("Chapter text", { exact: true })
    .press("ControlOrMeta+a");
  await page.getByRole("button", { name: "Bold", exact: true }).click();
  await page.getByLabel("Chapter text", { exact: true }).press("Home");
  for (let index = 0; index < 2; index++)
    await page.keyboard.press("ArrowRight");
  for (let index = 0; index < 8; index++)
    await page.keyboard.press("Shift+ArrowRight");
  await page
    .getByRole("button", { name: "Add note to selected passage", exact: true })
    .click();
  await page
    .getByRole("textbox", { name: "Note text", exact: true })
    .fill("Portable passage note");
  await page.getByText("Writing preferences", { exact: true }).click();
  await page.getByLabel("Writing size (px)").fill("22");
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.getByText("Organize chapters", { exact: true }).click();
  await page
    .getByLabel("Chapter status", { exact: true })
    .selectOption("Revising");
  await page.getByLabel("Chapter word target (optional)").fill("3000");
  await page
    .getByRole("button", { name: "Save chapter details", exact: true })
    .click();
  await page.getByLabel("Current chapter").selectOption({ label: "Chapter 9" });
  await page.getByRole("button", { name: REMOVE_CHAPTER }).click();
  await expect(page.getByRole("status")).toHaveText("Saved");
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download full backup" }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toMatch(
    /^My book \d{4}-\d{2}-\d{2}\.novelway$/,
  );
  const path = await download.path();
  if (!path) throw new Error("Backup download is missing");
  const file = {
    name: "book.novelway",
    mimeType: "application/zip",
    buffer: await readFile(path),
  };
  const other =
    await playwright[
      browserName === "chromium" ? "firefox" : "chromium"
    ].launch();
  const fresh = await other.newContext();
  try {
    const target = await fresh.newPage();
    await openBook(target);
    await target.getByLabel("Choose full backup").setInputFiles(file);
    await expect(target.getByRole("dialog")).toContainText("My book");
    await expect(target.getByRole("dialog")).toContainText("8 chapters");
    await target
      .getByRole("button", { name: "Restore this backup", exact: true })
      .click();
    await expect(
      target.getByRole("textbox", { name: "Chapter text" }),
    ).toHaveText("A portable chapter — café 星");
    await expect(
      target.getByLabel("Chapter text", { exact: true }).locator("strong"),
    ).toHaveText("A portable chapter \u2014 caf\u00e9 \u661f");
    await target.getByText("Writing preferences", { exact: true }).click();
    await expect(target.getByLabel("Writing size (px)")).toHaveValue("22");
    await expect(
      target.getByRole("textbox", { name: "Note text", exact: true }),
    ).toHaveValue("Portable private note — café 星");
    await expect(
      target.getByRole("textbox", {
        name: "Note title (optional)",
        exact: true,
      }),
    ).toHaveValue("Private cross-browser title");
    const notesList = target.getByLabel("Chapter notes", { exact: true });
    await notesList.selectOption({ label: "Untitled note — passage" });
    await expect(
      target.getByRole("textbox", { name: "Note text", exact: true }),
    ).toHaveValue("Portable passage note");
    await expect(
      target
        .getByRole("region", { name: "Note attachment" })
        .locator("blockquote"),
    ).toHaveText("portable");
    await notesList.selectOption({ label: "Private cross-browser title" });
    await expect(
      target.getByLabel("Current chapter").locator("optgroup"),
    ).toHaveCount(3);
    await target.getByText("Organize chapters", { exact: true }).click();
    await expect(
      target.getByRole("button", { name: "Restore Chapter 9", exact: true }),
    ).toBeVisible();
    await expect(
      target.getByLabel("Chapter status", { exact: true }),
    ).toHaveValue("Revising");
    await expect(
      target.getByLabel("Chapter word target (optional)"),
    ).toHaveValue("3000");
    await expect(target.getByLabel("Author name (optional)")).toHaveValue(
      "Portable author",
    );
    await expect(target.locator("#book-details [data-goal]")).toContainText(
      "50,000",
    );
    await target
      .getByLabel("Current chapter")
      .selectOption({ label: "Chapter 4" });
    await expect(target.getByLabel("Chapter text", { exact: true })).toHaveText(
      "A portable fourth chapter.",
    );
    await expect(target.getByLabel("Note text", { exact: true })).toHaveValue(
      /Act II/,
    );
    await target
      .getByLabel("Current chapter")
      .selectOption({ label: "Chapter 1" });
    await target
      .getByRole("textbox", { name: "Chapter text" })
      .fill("Keep this replaced chapter");
    await expect(target.getByRole("status")).toHaveText("Saved");
    await target
      .getByRole("textbox", { name: "Note text", exact: true })
      .fill("Retain this replaced private note");
    await expect(target.getByRole("status")).toHaveText("Saved");
    await target.getByLabel("Choose full backup").setInputFiles(file);
    await target
      .getByRole("button", { name: "Restore this backup", exact: true })
      .click();
    await expect(
      target.getByRole("textbox", { name: "Chapter text" }),
    ).toHaveText("A portable chapter — café 星");
    await target.reload();
    await expect(
      target.getByRole("textbox", { name: "Note text", exact: true }),
    ).toHaveValue("Portable private note — café 星");
    await expect(
      target.getByRole("textbox", { name: "Chapter text" }),
    ).toHaveText("A portable chapter — café 星");
    await expect(
      target.getByText(/download request does not prove/i),
    ).toBeVisible();
  } finally {
    await fresh.close();
    await other.close();
  }
});
