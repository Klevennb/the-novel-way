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

test("the idea board and its trash survive a browser restart with the server stopped", async ({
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
    await page.getByText("Idea board", { exact: true }).click();
    const board = page.locator("#idea-board");
    for (const title of ["Keeper", "Lighthouse", "Storm"]) {
      await board.getByLabel("New card title").fill(title);
      await board.getByRole("button", { name: "Add card" }).click();
    }
    await board.getByLabel("From card").selectOption({ label: "Keeper" });
    await board.getByLabel("To card").selectOption({ label: "Lighthouse" });
    await board.getByLabel("Connection label (optional)").fill("lives in");
    await board.getByRole("button", { name: "Connect cards" }).click();
    await board.locator(".idea-card", { hasText: "Storm" }).click();
    await board.getByRole("button", { name: "Remove card" }).click();
    await expect(board.getByText("Board saved", { exact: true })).toBeVisible();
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
    await page.getByText("Idea board", { exact: true }).click();
    const board = page.locator("#idea-board");
    await board.getByRole("button", { name: "List view" }).click();
    await expect(
      board.getByRole("list", { name: "Idea cards in list order" }),
    ).toContainText("Connections: to Lighthouse (lives in)");
    await expect(
      board.getByRole("button", { name: "Restore character card Storm" }),
    ).toBeVisible();
    await expect(page.locator("#offline-message")).toContainText(
      "Ready to reopen offline",
    );
  } finally {
    await reopened.close();
    await removeProfile(profile);
  }
});
