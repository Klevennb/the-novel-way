import type { Page } from "@playwright/test";
import { openBook } from "./book-navigation";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test, expect } from "./fixtures";
import { offlineServer } from "./offline-server";

async function removeProfile(profile: string) {
  if (
    path.dirname(profile) !== path.resolve(tmpdir()) ||
    !path.basename(profile).startsWith("nw-offline-")
  )
    throw new Error("Unexpected temporary profile path");
  await rm(profile, { recursive: true, force: true });
}
const prose = (page: Page) =>
  page.getByRole("textbox", { name: "Chapter text", exact: true });
const markers = (page: Page) => prose(page).locator(".footnote-marker");

async function addFootnote(page: Page, body: string) {
  await prose(page).focus();
  await page.keyboard.press("End");
  await page.locator("#footnote-button").click();
  await page.getByLabel("Footnote text", { exact: true }).fill(body);
  await page.getByRole("button", { name: "Save footnote" }).click();
  await expect(page.locator("#save-status")).toHaveText("Saved");
}

test("footnotes survive a browser restart with the server stopped and stay editable offline", async ({
  playwright,
  browserName,
}) => {
  const server = await offlineServer();
  const engine = playwright[browserName];
  const profile = await mkdtemp(path.join(tmpdir(), "nw-offline-"));
  const first = await engine.launchPersistentContext(profile);
  try {
    const page = await first.newPage();
    await openBook(page, "writing", server.url);
    await expect(page.locator("#offline-message")).toContainText(
      "Ready to reopen offline",
    );
    await page.getByRole("button", { name: "Create book" }).click();
    await prose(page).fill("Offline harbour words");
    await expect(page.locator("#save-status")).toHaveText("Saved");
    await addFootnote(page, "Tide tables");
  } finally {
    await first.close();
    await server.close();
  }
  const reopened = await engine.launchPersistentContext(profile, {
    offline: true,
  });
  try {
    const page = await reopened.newPage();
    await openBook(page, "writing", server.url);
    await expect(markers(page)).toHaveCount(1);
    await expect(markers(page).first()).toHaveAttribute("title", "Tide tables");
    await expect(page.locator("#word-count")).toHaveText("3 words");
    // The closed browser's claim persists, so this tab starts read-only.
    await expect(page.locator("#ownership")).toHaveText(/This tab|Read-only/);
    const takeover = page.getByRole("button", {
      name: "Take editing control",
      exact: true,
    });
    if (await takeover.isVisible()) {
      await takeover.click();
      await page
        .getByRole("button", { name: "Write in this tab", exact: true })
        .click();
    }
    await addFootnote(page, "Harbour log");
    await expect(markers(page)).toHaveCount(2);
    await expect(markers(page).nth(1)).toHaveText("Footnote 2");
  } finally {
    await reopened.close();
    await removeProfile(profile);
  }
});

test("citation references survive an offline restart with their current details", async ({
  playwright,
  browserName,
}) => {
  const server = await offlineServer();
  const engine = playwright[browserName];
  const profile = await mkdtemp(path.join(tmpdir(), "nw-offline-"));
  const first = await engine.launchPersistentContext(profile);
  try {
    const page = await first.newPage();
    await openBook(page, "writing", server.url);
    await expect(page.locator("#offline-message")).toContainText(
      "Ready to reopen offline",
    );
    await page.getByRole("button", { name: "Create book" }).click();
    await prose(page).fill("Offline harbour words");
    await expect(page.locator("#save-status")).toHaveText("Saved");
    await page
      .getByRole("button", { name: "Citations and references" })
      .click();
    await page.getByLabel("Title", { exact: true }).fill("Harbour tables");
    await page.getByRole("button", { name: "Add citation" }).click();
    await page.getByRole("button", { name: "Back to writing" }).click();
    await prose(page).focus();
    await page.keyboard.press("End");
    await page.locator("#cite-button").click();
    await page.getByRole("button", { name: "Insert citation" }).click();
    await expect(markers(page)).toHaveText(["Citation 1"]);
    await expect(page.locator("#save-status")).toHaveText("Saved");
  } finally {
    await first.close();
    await server.close();
  }
  const reopened = await engine.launchPersistentContext(profile, {
    offline: true,
  });
  try {
    const page = await reopened.newPage();
    await openBook(page, "writing", server.url);
    await expect(markers(page)).toHaveText(["Citation 1"]);
    await expect(page.locator("#word-count")).toHaveText("3 words");
    await markers(page).first().click();
    await expect(page.locator("#citation-dialog")).toContainText(
      "Harbour tables",
    );
  } finally {
    await reopened.close();
    await removeProfile(profile);
  }
});

test("the marker style survives an offline restart", async ({
  playwright,
  browserName,
}) => {
  const server = await offlineServer();
  const engine = playwright[browserName];
  const profile = await mkdtemp(path.join(tmpdir(), "nw-offline-"));
  const first = await engine.launchPersistentContext(profile);
  try {
    const page = await first.newPage();
    await openBook(page, "writing", server.url);
    await expect(page.locator("#offline-message")).toContainText(
      "Ready to reopen offline",
    );
    await page.getByRole("button", { name: "Create book" }).click();
    await prose(page).fill("Offline harbour words");
    await expect(page.locator("#save-status")).toHaveText("Saved");
    await addFootnote(page, "Tide tables");
    await page.getByRole("radio", { name: "Symbols (*, †, ‡, §)" }).check();
    await expect(page.locator("#save-status")).toHaveText("Saved");
  } finally {
    await first.close();
    await server.close();
  }
  const reopened = await engine.launchPersistentContext(profile, {
    offline: true,
  });
  try {
    const page = await reopened.newPage();
    await openBook(page, "writing", server.url);
    await expect(markers(page).locator('[aria-hidden="true"]')).toHaveText([
      "*",
    ]);
    await expect(markers(page).first()).toHaveAttribute("title", "Tide tables");
    await expect(
      page.getByRole("radio", { name: "Symbols (*, †, ‡, §)" }),
    ).toBeChecked();
    await expect(page.locator("#word-count")).toHaveText("3 words");
  } finally {
    await reopened.close();
    await removeProfile(profile);
  }
});
