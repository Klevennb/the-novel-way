import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";
import { prose } from "./transfer-helpers";

test("word-processor shortcuts format text and are shown on the toolbar", async ({
  page,
}) => {
  await openBook(page);
  await page.getByRole("button", { name: "Create book", exact: true }).click();
  const editor = prose(page);
  await editor.fill("The tide turned early.");
  await editor.focus();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("ControlOrMeta+b");
  await expect(editor.locator("strong")).toHaveText("The tide turned early.");
  await page.keyboard.press("ControlOrMeta+i");
  await expect(editor.locator("em")).toHaveText("The tide turned early.");
  await page.keyboard.press("ControlOrMeta+Alt+2");
  await expect(editor.locator("h2")).toHaveText("The tide turned early.");
  await page.keyboard.press("ControlOrMeta+Alt+0");
  await expect(editor.locator("h2")).toHaveCount(0);
  await page.keyboard.press("End");
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(editor.locator("hr")).toHaveCount(1);
  await page.keyboard.press("ControlOrMeta+z");
  await expect(editor.locator("hr")).toHaveCount(0);
  await page.keyboard.press("ControlOrMeta+Alt+f");
  const footnote = page.locator("#footnote-dialog");
  await expect(footnote).toBeVisible();
  await footnote.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(editor).toBeFocused();
  const bold = page
    .getByRole("group", { name: "Formatting controls" })
    .getByRole("button", { name: "Bold", exact: true });
  await expect(bold).toHaveAttribute(
    "aria-keyshortcuts",
    /^(Control|Meta)\+B$/,
  );
  await expect(bold).toHaveAttribute("title", /^Bold \((Ctrl\+B|⌘B)\)$/);
  await expect(page.locator("#save-status")).toHaveText("Saved");
  await page.reload();
  await expect(prose(page).locator("strong em, em strong")).toHaveText(
    "The tide turned early.",
  );
});
