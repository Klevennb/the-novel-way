import type { Page } from "@playwright/test";
import { expect } from "./fixtures";

/** Open the book's Planning page from the writing header, if not open. */
export async function openPlanning(page: Page) {
  const opener = page.getByRole("button", { name: "Planning", exact: true });
  await expect(opener).toBeVisible();
  if ((await opener.getAttribute("aria-pressed")) !== "true")
    await opener.click();
  await expect(page.getByRole("region", { name: "Planning" })).toBeVisible();
}

/** Leave the Planning page for the writing page, if Planning is open. */
export async function backToWriting(page: Page) {
  const planning = page.getByRole("region", { name: "Planning" });
  if (!(await planning.isVisible())) return;
  await planning
    .getByRole("button", { name: "Back to writing", exact: true })
    .click();
  await expect(planning).toBeHidden();
}
