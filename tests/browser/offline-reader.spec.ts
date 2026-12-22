import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";
import { addPicture, pngFile, prose, upload } from "./transfer-helpers";

test("the prepared reader opens for the first time offline and keeps its place", async ({
  page,
  context,
}) => {
  await openBook(page);
  await expect(page.locator("#offline-message")).toContainText(
    "Ready to reopen offline",
  );
  await page.getByRole("button", { name: "Create book" }).click();
  await prose(page).focus();
  for (let index = 1; index <= 40; index++) {
    await page.keyboard.insertText(`Offline paragraph ${index}.`);
    await page.keyboard.press("Enter");
  }
  await expect(page.getByRole("status")).toHaveText("Saved", {
    timeout: 30_000,
  });

  // The reader route has never been opened while online.
  await context.setOffline(true);
  await addPicture(page, pngFile("harbour.png"), "Boats at anchor", "Low tide");
  await expect(upload(page)).toBeHidden();
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.getByRole("link", { name: "Read book" }).click();
  const article = page.getByRole("article");
  await expect(article).toContainText("Offline paragraph 40.");
  const picture = article.getByRole("img", { name: "Boats at anchor" });
  await expect(picture).toBeVisible();
  await expect
    .poll(() =>
      picture.evaluate(
        (item) => item instanceof HTMLImageElement && item.naturalWidth > 0,
      ),
    )
    .toBe(true);
  await expect(article.locator("figcaption")).toHaveText("Low tide");

  const target = article.getByText("Offline paragraph 25.", { exact: true });
  await target.evaluate((element) => {
    const bar = document.querySelector(".reader-bar");
    window.scrollBy(
      0,
      element.getBoundingClientRect().top -
        (bar?.getBoundingClientRect().bottom ?? 0) +
        1,
    );
  });
  await page.getByRole("button", { name: "Reading settings" }).click();
  await page.getByLabel("Text size (px)").fill("24");
  await page.getByRole("button", { name: "Done" }).click();
  // Leaving through the app finishes remembering the place first.
  await page.getByRole("link", { name: "Write" }).click();
  await expect(prose(page)).toBeVisible();
  await page.getByRole("link", { name: "Read book" }).click();
  await expect(article).toContainText("Offline paragraph 25.");
  await expect
    .poll(() =>
      target.evaluate((element) => {
        const bar = document.querySelector(".reader-bar");
        return Math.abs(
          element.getBoundingClientRect().top -
            (bar?.getBoundingClientRect().bottom ?? 0),
        );
      }),
    )
    .toBeLessThan(30);
  await expect(target).toHaveCSS("font-size", "24px");
});

test("prepared fixed pages load their viewer and fonts offline", async ({
  page,
  context,
}) => {
  await openBook(page);
  await expect(page.locator("#offline-message")).toContainText(
    "Ready to reopen offline",
  );
  await page.getByRole("button", { name: "Create book" }).click();
  await prose(page).fill("The tide returned while the village slept.");
  await expect(page.getByRole("status")).toHaveText("Saved");
  await context.setOffline(true);
  await page.getByRole("link", { name: "Read book" }).click();
  await page.getByRole("button", { name: "Fixed pages", exact: true }).click();
  await expect(page.locator(".fixed-pdf")).toHaveAttribute(
    "data-artifact-key",
    /.+/,
    { timeout: 60000 },
  );
  await expect(page.locator(".fixed-pdf .textLayer").first()).toContainText(
    "The tide returned",
  );
  await page
    .getByRole("button", { name: "Scrolling reading", exact: true })
    .click();
  await expect(page.getByRole("article")).toContainText("The tide returned");
});

test("footnotes and cited sources open offline from saved details", async ({
  page,
  context,
}) => {
  await openBook(page);
  await expect(page.locator("#offline-message")).toContainText(
    "Ready to reopen offline",
  );
  await page.getByRole("button", { name: "Create book" }).click();
  await prose(page).fill("The tide turned early.");
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.getByRole("button", { name: "Citations and references" }).click();
  await page.getByLabel("Title", { exact: true }).fill("Harbour tables");
  await page
    .getByLabel("Web address", { exact: true })
    .fill("https://example.org/harbour-tables");
  await page.getByRole("button", { name: "Add citation" }).click();
  await page.getByRole("button", { name: "Back to writing" }).click();
  await prose(page).focus();
  await page.keyboard.press("End");
  await page.locator("#cite-button").click();
  await page.getByRole("button", { name: "Insert citation" }).click();
  await page.locator("#footnote-button").click();
  await page.getByLabel("Footnote text", { exact: true }).fill("Low water");
  await page.getByRole("button", { name: "Save footnote" }).click();
  await expect(page.getByRole("status")).toHaveText("Saved");

  await context.setOffline(true);
  await page.getByRole("link", { name: "Read book" }).click();
  const citation = page.getByRole("button", { name: "Citation 1" });
  await citation.focus();
  await page.keyboard.press("Enter");
  const details = page.locator("#reader-marker");
  await expect(details).toContainText("Harbour tables");
  await expect(details).toContainText("https://example.org/harbour-tables");
  await page.keyboard.press("Enter");
  await expect(citation).toBeFocused();
  await page.getByRole("button", { name: "Footnote 2" }).click();
  await expect(details).toContainText("Low water");
  await details.getByRole("button", { name: "Back to the text" }).click();
  await expect(page.getByRole("button", { name: "Footnote 2" })).toBeFocused();
});
