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

test("restore points survive a browser restart and recover a chapter with the server stopped", async ({
  playwright,
  browserName,
}) => {
  const server = await offlineServer();
  const engine = playwright[browserName];
  const profile = await mkdtemp(path.join(tmpdir(), "nw-offline-"));
  const first = await engine.launchPersistentContext(profile);
  try {
    const page = await first.newPage();
    await page.clock.setFixedTime("2026-12-04T12:00:00.000Z");
    await openBook(page, "writing", server.url);
    await expect(page.locator("#offline-message")).toContainText(
      "Ready to reopen offline",
    );
    await page.getByRole("button", { name: "Create book" }).click();
    const text = page.getByRole("textbox", {
      name: "Chapter text",
      exact: true,
    });
    await text.fill("Opening words");
    await expect(page.locator("#app").getByRole("status")).toHaveText("Saved");
    await page.clock.setFixedTime("2026-12-04T12:06:00.000Z");
    await text.fill("Opening words worth keeping");
    await expect(page.locator("#app").getByRole("status")).toHaveText("Saved");
    await expect(
      page.locator("#points-list li", { hasText: "Automatic restore point" }),
    ).toHaveCount(2);
    await page.clock.setFixedTime("2026-12-04T12:07:00.000Z");
    await text.fill("Lost by mistake");
    await expect(page.locator("#app").getByRole("status")).toHaveText("Saved");
  } finally {
    await first.close();
    await server.close();
  }
  const reopened = await engine.launchPersistentContext(profile, {
    offline: true,
  });
  try {
    const page = await reopened.newPage();
    await page.clock.setFixedTime("2026-12-04T12:08:00.000Z");
    await openBook(page, "writing", server.url);
    // The closed browser still held editing control; recovery needs it.
    await expect(page.locator("#ownership")).toHaveText(
      /This tab controls|Read-only/,
    );
    const take = page.getByRole("button", {
      name: "Take editing control",
      exact: true,
    });
    if (await take.isVisible()) {
      await take.click();
      await page
        .getByRole("button", { name: "Write in this tab", exact: true })
        .click();
    }
    const points = page.locator("#points-list li", {
      hasText: "Automatic restore point",
    });
    await expect(points).toHaveCount(2);
    await points
      .first()
      .getByRole("button", { name: /^Recover a chapter:/ })
      .click();
    await page
      .getByRole("button", { name: "Recover chapter", exact: true })
      .click();
    await expect(
      page.getByRole("textbox", { name: "Chapter text", exact: true }),
    ).toHaveText("Opening words worth keeping");
    await expect(
      page.locator("#points-list li", {
        hasText: "Saved before recovering a chapter",
      }),
    ).toHaveCount(1);
    await expect(page.locator("#offline-message")).toContainText(
      "Ready to reopen offline",
    );
  } finally {
    await reopened.close();
    await removeProfile(profile);
  }
});
