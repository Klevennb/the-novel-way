import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Page } from "@playwright/test";
import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";
import { offlineServer } from "./offline-server";
import { openPlanning } from "./planning-helpers";

const planning = (page: Page) => page.getByRole("region", { name: "Planning" });
const board = (page: Page) => page.locator("#idea-board");
async function addCard(page: Page, title: string) {
  await board(page).getByLabel("New card title").fill(title);
  await board(page).getByLabel("New card title").press("Enter");
  await expect(
    board(page).locator(".idea-card", { hasText: title }),
  ).toHaveCount(1);
}

async function removeProfile(profile: string) {
  if (
    path.dirname(profile) !== path.resolve(tmpdir()) ||
    !path.basename(profile).startsWith("nw-offline-")
  )
    throw new Error("Unexpected temporary profile path");
  await rm(profile, { recursive: true, force: true });
}

test("Planning reopens from its own address with the server stopped", async ({
  playwright,
  browserName,
}) => {
  const server = await offlineServer();
  const engine = playwright[browserName];
  const profile = await mkdtemp(path.join(tmpdir(), "nw-offline-"));
  const first = await engine.launchPersistentContext(profile);
  let address: string;
  try {
    const page = await first.newPage();
    await openBook(page, "writing", server.url);
    await expect(page.locator("#offline-message")).toContainText(
      "Ready to reopen offline",
    );
    await page.getByRole("button", { name: "Create book" }).click();
    await openPlanning(page);
    await addCard(page, "Keeper");
    await expect(page.locator("#save-status")).toHaveText("Saved");
    address = page.url();
  } finally {
    await first.close();
    await server.close();
  }
  const reopened = await engine.launchPersistentContext(profile, {
    offline: true,
  });
  try {
    const page = await reopened.newPage();
    expect(new URL(address).hash).toBe("#planning");
    await page.goto(address);
    await expect(planning(page)).toBeVisible();
    await expect(
      board(page).locator(".idea-card", { hasText: "Keeper" }),
    ).toHaveCount(1);
    await addCard(page, "Lighthouse");
    await expect(page.locator("#save-status")).toHaveText("Saved");
  } finally {
    await reopened.close();
    await removeProfile(profile);
  }
});
