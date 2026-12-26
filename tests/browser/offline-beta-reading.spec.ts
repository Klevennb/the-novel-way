import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";
import { addPicture, pngFile, prose, upload } from "./transfer-helpers";

test("both beta reading entry points open the local preview for the first time offline", async ({
  page,
  context,
}) => {
  await openBook(page);
  await expect(page.locator("#offline-message")).toContainText(
    "Ready to reopen offline",
  );
  await page.getByRole("button", { name: "Create book" }).click();
  await prose(page).focus();
  await page.keyboard.insertText("Offline harbour text.");
  await expect(page.getByRole("status")).toHaveText("Saved", {
    timeout: 30_000,
  });

  // Neither the workflow nor the reader has been opened while online.
  await context.setOffline(true);
  await addPicture(page, pngFile("harbour.png"), "Boats at anchor", "Low tide");
  await expect(upload(page)).toBeHidden();
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.getByRole("link", { name: "Beta Reading" }).click();
  const preview = page.locator("#round-chapter");
  await expect(preview).toContainText("Offline harbour text.");
  const picture = preview.getByRole("img", { name: "Boats at anchor" });
  await expect(picture).toBeVisible();
  await expect
    .poll(() =>
      picture.evaluate(
        (item) => item instanceof HTMLImageElement && item.naturalWidth > 0,
      ),
    )
    .toBe(true);
  await expect(page.locator("#round-unavailable")).toBeHidden();
  await page.getByLabel("Round name").fill("Offline round");
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(prose(page)).toContainText("Offline harbour text.");

  await page.getByRole("link", { name: "Read book" }).click();
  await page.getByRole("link", { name: "Share with beta readers" }).click();
  await expect(preview).toContainText("Offline harbour text.");
  await expect(page.getByLabel("Round name")).toHaveValue("");
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("article")).toContainText(
    "Offline harbour text.",
  );
});
