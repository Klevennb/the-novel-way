import { test, expect } from "./fixtures";
import { zipSync, strToU8 } from "fflate";

test("corrupt, truncated, unsafe and future packages cannot replace saved writing", async ({
  page,
}) => {
  await page.goto("/writing.html");
  await page.getByRole("button", { name: "Create book" }).click();
  const editor = page.getByRole("textbox", { name: "Chapter text" });
  await editor.fill("Irreplaceable original writing");
  await expect(page.getByRole("status")).toHaveText("Saved");
  const future = zipSync({
    "manifest.json": strToU8(
      JSON.stringify({ format: "the-novel-way-backup", formatVersion: 99 }),
    ),
  });
  const unsafe = zipSync({ "../book.json": strToU8("{}") });
  for (const buffer of [
    Buffer.from("corrupt"),
    Buffer.from(future.subarray(0, future.length - 1)),
    Buffer.from(future),
    Buffer.from(unsafe),
  ]) {
    await page.getByLabel("Choose full backup").setInputFiles({
      name: "bad.novelway",
      mimeType: "application/zip",
      buffer,
    });
    await expect(page.locator("#backup-error")).toContainText(
      "current book and selected package are preserved",
    );
    await expect(page.getByRole("dialog")).not.toBeVisible();
    await expect(editor).toHaveText("Irreplaceable original writing");
    await page.reload();
    await expect(editor).toHaveText("Irreplaceable original writing");
  }
});

test("an interrupted handoff remains reviewable after reopening and can be retried", async ({
  page,
}) => {
  await page.goto("/writing.html");
  await page.getByRole("button", { name: "Create book" }).click();
  const editor = page.getByRole("textbox", { name: "Chapter text" });
  await editor.fill("A preserved chapter");
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.evaluate(async () => {
    const backupPath = "/src/platform/browser/backup-repository.ts";
    const bookPath = "/src/features/book/index.ts";
    const {
      BrowserBackupRepository,
    }: typeof import("../../src/platform/browser/backup-repository") =
      await import(backupPath);
    const { createWritingBook }: typeof import("../../src/features/book") =
      await import(bookPath);
    const backup = new BrowserBackupRepository();
    const book = createWritingBook("UTC", {
      id: () => crypto.randomUUID(),
      now: () => "2026-12-04T12:00:00.000Z",
    });
    book.title = "Interrupted incoming book";
    await backup.stage({ active: { revision: 0, book }, recovery: [] });
    backup.close();
  });
  await page.reload();
  await expect(editor).toHaveText("A preserved chapter");
  const takeover = page.getByRole("button", {
    name: "Take editing control",
    exact: true,
  });
  if (await takeover.isVisible()) {
    await takeover.click();
    await page
      .getByRole("button", { name: "Take control", exact: true })
      .click();
  }
  await editor.fill("Latest saved before retry");
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page
    .getByRole("button", {
      name: "Review interrupted restore: Interrupted incoming book",
    })
    .click();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(editor).toHaveText("Latest saved before retry");
  await page
    .getByRole("button", {
      name: "Review interrupted restore: Interrupted incoming book",
    })
    .click();
  await page
    .getByRole("button", { name: "Restore this backup", exact: true })
    .click();
  // The old stage must not bypass a newer committed revision.
  await expect(page.locator("#backup-error")).toContainText("preview again");
  await page
    .getByRole("button", {
      name: /^Restore whole book: Interrupted incoming book/,
    })
    .click();
  await page
    .getByRole("button", { name: "Restore this backup", exact: true })
    .click();
  await expect(editor).toHaveText("");
  await page
    .getByText("Earlier books and legacy recovery", { exact: true })
    .click();
  await page
    .getByRole("button", {
      name: /^Review legacy recovery: My book/,
    })
    .first()
    .click();
  await page
    .getByRole("button", { name: "Restore this backup", exact: true })
    .click();
  await expect(editor).toHaveText("Latest saved before retry");
});
