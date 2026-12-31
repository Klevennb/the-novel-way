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

test("citations survive a browser restart with the server stopped and stay editable offline", async ({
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
    await page
      .getByRole("button", { name: "Citations and references" })
      .click();
    const citations = page.locator("#citations");
    await citations.getByLabel("Title", { exact: true }).fill("Tide tables");
    await citations
      .getByLabel("Web address", { exact: true })
      .fill("https://tides.example/table");
    await citations.getByRole("button", { name: "Add citation" }).click();
    await expect(
      citations.getByText("Citations saved", { exact: true }),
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
    await page
      .getByRole("button", { name: "Citations and references" })
      .click();
    const citations = page.locator("#citations");
    const sources = citations.getByRole("list", { name: "Sources" });
    await expect(sources).toContainText("Tide tables");
    await expect(sources.getByRole("link")).toHaveAttribute(
      "href",
      "https://tides.example/table",
    );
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
    await citations.getByLabel("Title", { exact: true }).fill("Harbour log");
    await citations.getByRole("button", { name: "Add citation" }).click();
    await expect(
      citations.getByText("Citations saved", { exact: true }),
    ).toBeVisible();
    await expect(sources.getByRole("listitem")).toHaveCount(2);
  } finally {
    await reopened.close();
    await removeProfile(profile);
  }
});
