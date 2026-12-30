import type { Page } from "@playwright/test";
import { expect } from "./fixtures";
import { bookWith, chapter, paragraph } from "./reader-fixtures";
import { activateAndEnable, downloadKey, openSharing } from "./sharing-helpers";

export async function prepare(page: Page) {
  const { panel } = await openSharing(
    page,
    bookWith([
      chapter("c1", "Harbour", [paragraph("p", "Boats in the mist.")]),
      chapter("c2", "Storm", [paragraph("p2", "A dark sky.")]),
    ]),
  );
  await activateAndEnable(panel);
  await downloadKey(page, panel);
  await publish(page, "Spring readers");
}

export async function publish(page: Page, name: string) {
  await page.getByLabel("Round name").fill(name);
  await page.getByRole("button", { name: "Review and publish…" }).click();
  await page
    .getByRole("button", { name: "Publish round", exact: true })
    .click();
  await expect(
    page.locator(".round-item").last().getByRole("heading"),
  ).toHaveText(name);
}

export async function manage(page: Page) {
  await page
    .locator(".round-item")
    .last()
    .getByRole("button", { name: "General link…" })
    .click();
  return page.getByRole("dialog", { name: "General link" });
}

export async function linkFor(
  page: Page,
  limit: number,
  replace = false,
  approval = false,
) {
  const dialog = await manage(page);
  if (approval)
    await dialog.getByLabel("Entry method").selectOption("approval");
  await dialog.getByLabel("Reader limit").fill(String(limit));
  await dialog
    .getByRole("button", {
      name: replace ? "Replace general link" : "Create general link",
    })
    .click();
  const field = dialog.getByLabel("General link", { exact: true });
  await expect(field).toBeFocused();
  const link = await field.inputValue();
  expect(/^#join=[A-Za-z0-9_-]{43}$/.test(new URL(link).hash)).toBe(true);
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator(".round-item").last()).toContainText(
    `of ${limit} places`,
  );
  return link;
}
