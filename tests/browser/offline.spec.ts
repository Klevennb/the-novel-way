import { REMOVE_CHAPTER } from "./chapter-helpers";
import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";
import { png } from "../unit/image-fixtures";

test("the loaded writing app commits canonical prose and activity without a network", async ({
  page,
  context,
}) => {
  await openBook(page);
  await expect(page.locator('script[src="/@vite/client"]')).toHaveCount(0);
  await page.getByLabel("Guided three-act outline", { exact: true }).check();
  await page.getByLabel("Set a writing goal").check();
  await page.getByRole("button", { name: "Create book" }).click();
  await expect(
    page.getByRole("textbox", { name: "Chapter text" }),
  ).toBeVisible();
  const second = await context.newPage();
  await openBook(second);
  await expect(
    second.getByRole("textbox", { name: "Chapter text", exact: true }),
  ).not.toBeEditable();
  await context.setOffline(true);
  await page
    .getByRole("textbox", { name: "Chapter text" })
    .fill("Writing while offline.");
  await expect(page.getByRole("status")).toHaveText("Saved");
  await expect(
    second.getByRole("textbox", { name: "Chapter text", exact: true }),
  ).toHaveText("Writing while offline.");
  await second
    .getByRole("button", { name: "Take editing control", exact: true })
    .click();
  await second
    .getByRole("button", { name: "Write in this tab", exact: true })
    .click();
  await expect(
    page.getByRole("textbox", { name: "Chapter text", exact: true }),
  ).not.toBeEditable();
  await second
    .getByRole("textbox", { name: "Chapter text", exact: true })
    .fill("Writing with offline ownership.");
  await expect(second.getByRole("status")).toHaveText("Saved");
  await second
    .getByRole("textbox", { name: "Note title (optional)", exact: true })
    .fill("Private offline title");
  await second
    .getByRole("textbox", { name: "Note text", exact: true })
    .fill("Private notes saved and restored offline.");
  await expect(second.getByRole("status")).toHaveText("Saved");
  await second.getByText("Organize chapters", { exact: true }).click();
  await second
    .getByLabel("Chapter status", { exact: true })
    .selectOption("Revising");
  await second.getByLabel("Chapter word target (optional)").fill("3000");
  await second
    .getByRole("button", { name: "Save chapter details", exact: true })
    .click();
  await second
    .getByLabel("Current chapter")
    .selectOption({ label: "Chapter 9" });
  await second.getByRole("button", { name: REMOVE_CHAPTER }).click();
  await second
    .getByLabel("Current chapter")
    .selectOption({ label: "Chapter 1" });
  await expect(second.getByRole("status")).toHaveText("Saved");
  await second
    .getByLabel("Chapter text", { exact: true })
    .press("ControlOrMeta+a");
  await second.getByRole("button", { name: "Bold", exact: true }).click();
  await second.getByLabel("Chapter text", { exact: true }).press("Home");
  for (let index = 0; index < 13; index++)
    await second.keyboard.press("ArrowRight");
  for (let index = 0; index < 7; index++)
    await second.keyboard.press("Shift+ArrowRight");
  await second
    .getByRole("button", { name: "Add note to selected passage", exact: true })
    .click();
  await second
    .getByRole("textbox", { name: "Note text", exact: true })
    .fill("Offline passage note");
  await second
    .getByLabel("Chapter notes", { exact: true })
    .selectOption({ label: "Private offline title" });
  await second.getByText("Writing preferences", { exact: true }).click();
  await second.getByLabel("Writing font", { exact: true }).selectOption("mono");
  await expect(second.getByRole("status")).toHaveText("Saved");
  const download = second.waitForEvent("download");
  await second.getByRole("button", { name: "Download recovery copy" }).click();
  expect((await download).suggestedFilename()).toMatch(
    /^My book \d{4}-\d{2}-\d{2} recovery\.json$/,
  );
  const backup = second.waitForEvent("download");
  await second.getByRole("button", { name: "Download full backup" }).click();
  const fullBackup = await backup;
  expect(fullBackup.suggestedFilename()).toMatch(
    /^My book \d{4}-\d{2}-\d{2}\.novelway$/,
  );
  const path = await fullBackup.path();
  if (!path) throw new Error("Offline backup is missing");
  await second.getByLabel("Choose full backup").setInputFiles(path);
  await expect(second.getByRole("dialog")).toContainText("My book");
  await second
    .getByRole("button", { name: "Restore this backup", exact: true })
    .click();
  await expect(
    second.getByRole("textbox", { name: "Chapter text" }),
  ).toHaveText("Writing with offline ownership.");
  await expect(
    second.getByRole("textbox", { name: "Note text", exact: true }),
  ).toHaveValue("Private notes saved and restored offline.");
  await expect(
    second.getByLabel("Current chapter").locator("optgroup"),
  ).toHaveCount(3);
  await expect(second.locator("#book-details [data-goal]")).toContainText(
    "50,000",
  );
  await second.getByText("Organize chapters", { exact: true }).click();
  await expect(
    second.getByRole("button", { name: "Restore Chapter 9", exact: true }),
  ).toBeVisible();
  await expect(
    second.getByLabel("Chapter status", { exact: true }),
  ).toHaveValue("Revising");
  await expect(second.getByLabel("Chapter word target (optional)")).toHaveValue(
    "3000",
  );
  await second
    .getByRole("button", { name: "Restore Chapter 9", exact: true })
    .click();
  await expect(second.getByRole("status")).toHaveText("Saved");
  await second
    .getByLabel("Current chapter")
    .selectOption({ label: "Chapter 4" });
  await expect(second.getByLabel("Note text", { exact: true })).toHaveValue(
    /Act II/,
  );
  await second
    .getByLabel("Current chapter")
    .selectOption({ label: "Chapter 1" });
  await context.setOffline(false);
  await second.reload();
  await expect(
    second.getByRole("textbox", { name: "Note title (optional)", exact: true }),
  ).toHaveValue("Private offline title");
  await expect(
    second.getByRole("textbox", { name: "Note text", exact: true }),
  ).toHaveValue("Private notes saved and restored offline.");
  await second
    .getByLabel("Chapter notes", { exact: true })
    .selectOption({ label: "Untitled note — passage" });
  await expect(
    second.getByRole("textbox", { name: "Note text", exact: true }),
  ).toHaveValue("Offline passage note");
  await expect(
    second
      .getByRole("region", { name: "Note attachment" })
      .locator("blockquote"),
  ).toHaveText("offline");
  await expect(
    second.getByRole("textbox", { name: "Chapter text" }),
  ).toHaveText("Writing with offline ownership.");
  await expect(
    second.getByLabel("Chapter text", { exact: true }).locator("strong"),
  ).toHaveText("Writing with offline ownership.");
  await second.getByText("Writing preferences", { exact: true }).click();
  await expect(second.getByLabel("Writing font", { exact: true })).toHaveValue(
    "mono",
  );
  await second.close();
});

test("pictures are added, backed up and restored from local bytes without a network", async ({
  page,
  context,
}) => {
  await openBook(page);
  await page.getByRole("button", { name: "Create book" }).click();
  const text = page.getByRole("textbox", { name: "Chapter text", exact: true });
  await text.fill("An offline harbour.");
  await expect(page.getByRole("status")).toHaveText("Saved");
  await context.setOffline(true);
  await page
    .getByRole("button", { name: "Insert picture…", exact: true })
    .click();
  const upload = page.getByRole("dialog", { name: /picture/i });
  await page.getByLabel("Picture file (JPEG, PNG or WebP)").setInputFiles({
    name: "harbour.png",
    mimeType: "image/png",
    buffer: Buffer.from(png(320, 240)),
  });
  await upload.getByLabel(/^Alt text/).fill("Boats at anchor");
  await upload.getByLabel(/^Caption/).fill("Low tide");
  await upload
    .getByRole("button", { name: "Add picture", exact: true })
    .click();
  await expect(upload).toBeHidden();
  await expect(page.getByRole("status")).toHaveText("Saved");
  const image = text.locator("figure img");
  const loaded = () =>
    image.evaluate(
      (item) =>
        item instanceof HTMLImageElement &&
        item.complete &&
        item.naturalWidth > 0 &&
        item.src.startsWith("blob:"),
    );
  await expect.poll(loaded).toBe(true);
  const backup = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download full backup" }).click();
  const path = await (await backup).path();
  if (!path) throw new Error("Offline backup is missing");
  await page.getByLabel("Choose full backup").setInputFiles(path);
  await expect(page.getByRole("dialog")).toContainText("1 picture");
  await page
    .getByRole("button", { name: "Restore this backup", exact: true })
    .click();
  await expect(text.locator("figcaption")).toHaveText("Low tide");
  await expect.poll(loaded).toBe(true);
  await context.setOffline(false);
  await page.reload();
  await expect(image).toHaveAttribute("alt", "Boats at anchor");
  await expect.poll(loaded).toBe(true);
});

test("the loaded production harness generates and reads a PDF and saves a fixture offline", async ({
  page,
  context,
}) => {
  // This gate covers the loaded harness; offline-startup also covers cold startup.
  await page.goto("/experiments.html");
  await expect(page.locator('script[src="/@vite/client"]')).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Generate sample PDF", exact: true }),
  ).toBeVisible();
  await context.setOffline(true);
  await page
    .getByRole("button", { name: "Generate sample PDF", exact: true })
    .click();
  await expect(page.locator("#pdf-status")).toContainText("Page 1 of");
  await expect(page.locator(".textLayer").first()).toContainText("Lantern");
  await page.getByRole("button", { name: "Run storage demonstration" }).click();
  await expect(page.locator("#storage pre")).toContainText("Restored fixture");
});
