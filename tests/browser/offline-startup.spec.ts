import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";
import { offlineServer } from "./offline-server";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

async function removeProfile(profile: string) {
  if (
    path.dirname(profile) !== path.resolve(tmpdir()) ||
    !path.basename(profile).startsWith("nw-offline-")
  )
    throw new Error("Unexpected temporary profile path");
  await rm(profile, { recursive: true, force: true });
}

test("prepared production app reopens and saves across offline navigation", async ({
  page,
  context,
}) => {
  const requests: string[] = [];
  context.on("request", (request) => {
    if (/^https?:/.test(request.url())) requests.push(request.url());
  });
  await openBook(page);
  await expect(page.locator("#offline-message")).toContainText(
    "Ready to reopen offline",
  );
  await page.getByRole("button", { name: "Create book" }).click();
  const editor = page.getByRole("textbox", {
    name: "Chapter text",
    exact: true,
  });
  await editor.fill("A book prepared online.");
  await expect(page.getByRole("status")).toHaveText("Saved");
  await context.setOffline(true);
  await page.reload();
  await expect(editor).toHaveText("A book prepared online.");
  if (!(await editor.isEditable())) {
    await page
      .getByRole("button", { name: "Take editing control", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Write in this tab", exact: true })
      .click();
  }
  await editor.fill("An offline chapter survives reopening.");
  await editor.press("ControlOrMeta+a");
  await page.getByRole("button", { name: "Italic", exact: true }).click();
  await page.getByText("Writing preferences", { exact: true }).click();
  await page.getByLabel("Writing line height").fill("2");
  await page.getByRole("button", { name: "Add chapter note" }).click();
  await page
    .getByRole("textbox", { name: "Note text", exact: true })
    .fill("A private note written without a connection.");
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.getByRole("link", { name: "Bookshelf" }).click();
  await expect(page.locator("#shelf a:not(.new)")).toBeVisible();
  await page.getByRole("link", { name: "Start New Novel" }).click();
  await page.getByLabel("Book title", { exact: true }).fill("Offline novel");
  await page.getByRole("button", { name: "Create book" }).click();
  await expect(editor).toHaveText("");
  await page.getByRole("link", { name: "Bookshelf" }).click();
  await expect(page.getByRole("link", { name: /Offline novel/ })).toBeVisible();
  await page.goto("/experiments.html");
  await expect(
    page.getByRole("button", { name: "Generate sample PDF", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Generate sample PDF", exact: true })
    .click();
  await expect(page.locator("#pdf-status")).toContainText("Page 1 of");
  await page.getByRole("link", { name: "Open the writing app" }).click();
  await page.getByRole("link", { name: /My book/ }).click();
  await expect(editor).toHaveText("An offline chapter survives reopening.");
  await expect(
    page.getByRole("textbox", { name: "Note text", exact: true }),
  ).toHaveValue("A private note written without a connection.");
  await expect(editor.locator("em")).toHaveText(
    "An offline chapter survives reopening.",
  );
  await page.getByText("Writing preferences", { exact: true }).click();
  await expect(page.getByLabel("Writing line height")).toHaveValue("2");
  expect(
    requests.every((url) => new URL(url).origin === "http://127.0.0.1:4173"),
  ).toBe(true);
});

test("partial preparation and evicted assets are repairable without changing the book", async ({
  page,
  context,
}) => {
  const server = await offlineServer();
  try {
    server.state.missing = true;
    await openBook(page, "writing", server.url);
    await expect(page.locator("#offline-message")).toContainText(
      "Offline preparation is incomplete",
    );
    await page.getByRole("button", { name: "Create book" }).click();
    const editor = page.getByRole("textbox", {
      name: "Chapter text",
      exact: true,
    });
    await editor.fill("Preserved through failed preparation.");
    await expect(page.getByRole("status")).toHaveText("Saved");
    server.state.missing = false;
    await page.getByRole("button", { name: "Prepare offline use" }).click();
    await expect(page.locator("#offline-message")).toContainText(
      "Ready to reopen offline",
    );
    await page.evaluate(async () => {
      for (const name of await caches.keys()) {
        if (name.startsWith("novel-way-assets-"))
          await (await caches.open(name)).delete("/fonts/OFL.txt");
      }
    });
    // Firefox's protocol offline emulation does not reliably block fetches
    // originating in a service worker. Fail the real HTTP resource as well.
    server.state.missing = true;
    await context.setOffline(true);
    await page.reload();
    await expect(page.locator("#offline-message")).toContainText(
      "Offline preparation is incomplete",
    );
    await expect(editor).toHaveText("Preserved through failed preparation.");
    await context.setOffline(false);
    server.state.missing = false;
    await page.getByRole("button", { name: "Prepare offline use" }).click();
    await expect(page.locator("#offline-message")).toContainText(
      "Ready to reopen offline",
    );
    await expect(editor).toHaveText("Preserved through failed preparation.");
  } finally {
    await server.close();
  }
});

test("an available update waits while unsaved writing and navigation protection remain intact", async ({
  page,
  context,
  browserName,
}) => {
  const server = await offlineServer();
  try {
    await openBook(page, "writing", server.url);
    await expect(page.locator("#offline-message")).toContainText(
      "Ready to reopen offline",
    );
    await page.getByRole("button", { name: "Create book" }).click();
    await page.clock.install();
    // The fake clock keeps running until pauseAt arrives, so aim ahead of it.
    await page.clock.pauseAt(Date.now() + 5_000);
    const editor = page.getByRole("textbox", {
      name: "Chapter text",
      exact: true,
    });
    await editor.fill("An unsaved draft during an application update.");
    await expect(page.getByRole("status")).toHaveText("Unsaved");
    server.state.update = true;
    await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.getRegistration();
      await registration?.update();
    });
    await expect(page.locator("#offline-message")).toContainText(
      "An update is ready",
    );
    await expect(page.getByRole("status")).toHaveText("Unsaved");
    await expect(editor).toHaveText(
      "An unsaved draft during an application update.",
    );
    await page.getByRole("link", { name: "Read book" }).click();
    await expect(
      page.getByRole("dialog", { name: "Keep your writing before leaving" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Stay here", exact: true }).click();
    await page.clock.runFor(400);
    await expect(page.getByRole("status")).toHaveText("Saved");
    const next = await context.newPage();
    await page.close();
    // Opening immediately can let the old worker claim another client before
    // the browser activates the waiting update. Observe the completed handoff
    // while no app tab is controlled, then reopen the saved writing.
    if (browserName === "chromium")
      await expect
        .poll(async () => {
          const states = await Promise.allSettled(
            context
              .serviceWorkers()
              .map((worker) =>
                worker.evaluate<boolean>(
                  "self.registration.waiting === null && self.registration.active?.state === 'activated'",
                ),
              ),
          );
          return states.some(
            (state) => state.status === "fulfilled" && state.value,
          );
        })
        .toBe(true);
    await openBook(next, "writing", server.url);
    await expect(
      next.getByRole("textbox", { name: "Chapter text", exact: true }),
    ).toHaveText("An unsaved draft during an application update.");
    await expect(next.locator("#offline-message")).toContainText(
      "Ready to reopen offline",
    );
    await expect
      .poll(() =>
        next.evaluate(async () =>
          (await caches.keys()).filter((name) =>
            name.startsWith("novel-way-assets-"),
          ),
        ),
      )
      .toEqual([expect.stringMatching(/-update$/)]);
  } finally {
    await server.close();
  }
});

test("a prepared book survives a complete browser restart with the HTTP server stopped", async ({
  playwright,
  browserName,
}) => {
  const server = await offlineServer();
  const engine = playwright[browserName];
  // Chromium's storage paths can exceed Windows path limits under the long
  // test-result name. Use a fresh, short profile for the actual restart.
  const profile = await mkdtemp(path.join(tmpdir(), "nw-offline-"));
  const first = await engine.launchPersistentContext(profile);
  try {
    const page = await first.newPage();
    await openBook(page, "writing", server.url);
    await expect(page.locator("#offline-message")).toContainText(
      "Ready to reopen offline",
    );
    await page.getByLabel("Guided three-act outline", { exact: true }).check();
    await page.getByLabel("Author name (optional)").fill("Offline author");
    await page.getByLabel("Set a writing goal").check();
    await page.getByRole("button", { name: "Create book" }).click();
    await page
      .getByLabel("Current chapter")
      .selectOption({ label: "Chapter 4" });
    await page.getByLabel("Note text", { exact: true }).fill("My offline plan");
    await page
      .getByRole("textbox", { name: "Chapter text", exact: true })
      .fill("Offline after a browser restart.");
    await expect(page.getByRole("status")).toHaveText("Saved");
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
    await expect(
      page.getByLabel("Current chapter").locator("option"),
    ).toHaveCount(9);
    await expect(
      page.getByLabel("Current chapter").locator("optgroup"),
    ).toHaveCount(3);
    await expect(page.getByLabel("Author name (optional)")).toHaveValue(
      "Offline author",
    );
    await expect(page.locator("#book-details [data-goal]")).toContainText(
      "50,000",
    );
    await page
      .getByLabel("Current chapter")
      .selectOption({ label: "Chapter 4" });
    await expect(page.getByLabel("Note text", { exact: true })).toHaveValue(
      "My offline plan",
    );
    await expect(
      page.getByRole("textbox", { name: "Chapter text", exact: true }),
    ).toHaveText("Offline after a browser restart.");
    await expect(page.locator("#offline-message")).toContainText(
      "Ready to reopen offline",
    );
  } finally {
    await reopened.close();
    await removeProfile(profile);
  }
});
