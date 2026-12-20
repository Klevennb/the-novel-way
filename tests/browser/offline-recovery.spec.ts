import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";
import { offlineServer } from "./offline-server";

for (const missing of ["html", "javascript", "stalled javascript"]) {
  test(`missing ${missing} shows an offline recovery page and repairs online without losing prose`, async ({
    page,
  }) => {
    const server = await offlineServer();
    try {
      await openBook(page, "writing", server.url);
      await expect(page.locator("#offline-message")).toContainText(
        "Ready to reopen offline",
      );
      await page.getByRole("button", { name: "Create book" }).click();
      await page
        .getByRole("textbox", { name: "Chapter text", exact: true })
        .fill("Book preserved when application files disappear.");
      await expect(page.getByRole("status")).toHaveText("Saved");
      await page.evaluate(async (missing) => {
        for (const name of await caches.keys()) {
          if (!name.startsWith("novel-way-assets-")) continue;
          const cache = await caches.open(name);
          for (const request of await cache.keys()) {
            const pathname = new URL(request.url).pathname;
            if (
              (missing === "html" && pathname === "/writing.html") ||
              (missing.includes("javascript") &&
                /\/writing-[^/]+\.js$/.test(pathname))
            )
              await cache.delete(request);
          }
        }
      }, missing);
      // Real server failure reaches worker fetches in both browsers.
      server.state.unavailable = missing !== "stalled javascript";
      server.state.stalled = missing === "stalled javascript";
      server.state.stallJavascript = missing === "stalled javascript";
      await page.reload();
      await expect(
        page.getByRole("heading", { name: "Reconnect to reopen your book" }),
      ).toBeVisible();
      await expect(
        page.getByRole("link", { name: "Retry opening the writing app" }),
      ).toBeVisible();
      server.state.unavailable = false;
      server.state.stalled = false;
      server.state.resume();
      await page
        .getByRole("link", { name: "Retry opening the writing app" })
        .click();
      await page.locator("#shelf a:not(.new)").click();
      await expect(
        page.getByRole("textbox", { name: "Chapter text", exact: true }),
      ).toHaveText("Book preserved when application files disappear.");
      await expect(page.locator("#offline-message")).toContainText(
        "Ready to reopen offline",
      );
    } finally {
      server.state.resume();
      await server.close();
    }
  });
}

test("stalled initial preparation reaches an actionable retry state", async ({
  page,
}) => {
  const server = await offlineServer();
  try {
    server.state.stalled = true;
    await page.clock.install();
    await page.clock.pauseAt(new Date());
    await openBook(page, "writing", server.url);
    await expect(page.locator("#offline-message")).toContainText(
      "Preparing offline use",
    );
    await expect
      .poll(() =>
        page.evaluate(
          async () =>
            !!(await navigator.serviceWorker.getRegistration())?.installing,
        ),
      )
      .toBe(true);
    await page.clock.runFor(120_001);
    await expect(
      page.getByRole("button", { name: "Prepare offline use" }),
    ).toBeVisible();
    server.state.stalled = false;
    server.state.resume();
    await page.getByRole("button", { name: "Prepare offline use" }).click();
    await expect(page.locator("#offline-message")).toContainText(
      "Ready to reopen offline",
    );
  } finally {
    server.state.resume();
    await server.close();
  }
});
