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

test("mind maps, their layout and their trash survive a browser restart with the server stopped", async ({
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
    await page.getByText("Mind maps", { exact: true }).click();
    const maps = page.locator("#mind-maps");
    await maps.getByLabel("New map name").fill("Plot");
    await maps.getByLabel("Central topic").fill("The storm year");
    await maps.getByRole("button", { name: "Create map" }).click();
    await expect(
      maps.getByText("Mind maps saved", { exact: true }),
    ).toBeVisible();
    await maps
      .getByRole("button", { name: "Copy to idea board", exact: true })
      .press("Enter");
    // Each new branch becomes the selected node.
    await maps.getByLabel("New branch title").fill("Arrival");
    await maps.getByRole("button", { name: "Add child branch" }).click();
    await maps.getByLabel("New branch title").fill("Departure");
    await maps.getByRole("button", { name: "Add sibling branch" }).click();
    await maps.getByLabel("New branch title").fill("The ferry");
    await maps.getByRole("button", { name: "Add child branch" }).click();
    await maps.locator(".mind-map-node", { hasText: "Arrival" }).click();
    await maps.getByRole("button", { name: "Remove branch" }).click();
    await maps.getByRole("button", { name: "Zoom out" }).click();
    await expect(
      maps.getByText("Mind maps saved", { exact: true }),
    ).toBeVisible();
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
    await page.getByText("Mind maps", { exact: true }).click();
    const maps = page.locator("#mind-maps");
    await page.getByText("Idea board", { exact: true }).click();
    await expect(page.locator("#idea-board .idea-card")).toHaveCount(1);
    await expect(page.locator("#idea-board .idea-card")).toContainText(
      "The storm year",
    );
    await expect(maps).toContainText("Zoom 75%");
    await maps.getByRole("button", { name: "Outline view" }).click();
    await expect(maps.getByRole("tree")).toContainText("The ferry");
    await expect(
      maps.getByRole("button", {
        name: "Restore branch Arrival (1 node) under The storm year",
      }),
    ).toBeVisible();
    await expect(page.locator("#offline-message")).toContainText(
      "Ready to reopen offline",
    );
  } finally {
    await reopened.close();
    await removeProfile(profile);
  }
});
