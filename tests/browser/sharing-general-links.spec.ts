import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { bookWith, chapter, paragraph } from "./reader-fixtures";
import {
  activateAndEnable,
  APP,
  downloadKey,
  openSharing,
  SERVICE,
} from "./sharing-helpers";
import { overflow, smallTargets } from "./accessibility-audit";

test.use({ baseURL: APP, screenshot: "off" });

async function prepare(page: Page) {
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

async function publish(page: Page, name: string) {
  await page.getByLabel("Round name").fill(name);
  await page.getByRole("button", { name: "Review and publish…" }).click();
  await page
    .getByRole("button", { name: "Publish round", exact: true })
    .click();
  await expect(
    page.locator(".round-item").last().getByRole("heading"),
  ).toHaveText(name);
}

async function manage(page: Page) {
  await page
    .locator(".round-item")
    .last()
    .getByRole("button", { name: "General link…" })
    .click();
  return page.getByRole("dialog", { name: "General link" });
}

async function linkFor(page: Page, limit: number, replace = false) {
  const dialog = await manage(page);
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

async function join(page: Page, link: string, name = "") {
  await page.goto(link);
  const form = page.getByRole("main");
  await expect(form).toContainText(/another browser/i);
  await expect(form).toContainText(/clearing/i);
  await expect(form).toContainText(/history.*drafts.*conversations/i);
  expect(new URL(page.url()).hash).toBe("");
  await expect(form).not.toContainText(
    /Harbour|Spring readers|Boats in the mist/,
  );
  await page.getByLabel("Display name").fill(name);
  await page.getByRole("button", { name: "Join round" }).click();
  await expect(
    page.getByRole("button", { name: "Start reading" }),
  ).toBeVisible();
}

test("a stale form cannot bypass a pause, full round or replacement, and admitted browsers return through either link", async ({
  page,
  browser,
}) => {
  await prepare(page);
  const old = await linkFor(page, 2);
  const admitted = await browser.newContext();
  const fresh = await browser.newContext();
  try {
    const reader = await admitted.newPage();
    await join(reader, old);
    const visitor = await fresh.newPage();
    await visitor.goto(old);
    const submit = visitor.getByRole("button", { name: "Join round" });
    await expect(submit).toBeVisible();
    const paused = await manage(page);
    await paused.getByRole("button", { name: "Pause invitations" }).click();
    await expect(page.locator(".round-item")).toContainText(
      "New invitations paused",
    );
    await submit.click();
    await expect(visitor.getByRole("alert")).toContainText("paused");
    await visitor.goto(old);
    await expect(visitor.getByRole("alert")).toContainText("paused");
    await expect(submit).toBeHidden();
    await reader.goto(old);
    await expect(reader.locator(".disclosure")).toContainText("Reader 1");
    // A visit to the welcome screen alone must not write a reading place.
    await reader.goto(APP + "/beta-reader.html");
    expect(
      await reader.evaluate(() =>
        Object.keys(localStorage).filter((key) =>
          key.startsWith("beta-reading:"),
        ),
      ),
    ).toEqual([]);
    const resumed = await manage(page);
    await resumed.getByRole("button", { name: "Resume invitations" }).click();
    await expect(page.locator(".round-item")).toContainText(
      "Open to new readers",
    );
    const next = await linkFor(page, 2, true);
    expect(next).not.toBe(old);
    await visitor.goto(old);
    await expect(visitor.getByRole("alert")).toContainText("replaced");
    await expect(submit).toBeHidden();
    for (const link of [old, next]) {
      await reader.goto(link);
      await expect(reader.locator(".disclosure")).toContainText("Reader 1");
    }
    await join(visitor, next, "Sasha");
    await expect(visitor.locator(".disclosure")).toContainText("Reader 2");
    // Even an author following the invitation uses only the general link.
    const response = page.waitForResponse(
      (r) =>
        r.url() === SERVICE + "/v1/general" && r.request().method() === "GET",
    );
    await page.goto(next);
    const inspection = await response;
    expect(
      inspection.request().headers()["authorization"] ===
        `Bearer ${new URL(next).hash.slice(6)}`,
    ).toBe(true);
    expect(await inspection.json()).toEqual({
      roundId: expect.any(String),
      state: "full",
    });
    await expect(page.getByRole("alert")).toContainText("All places");
    await expect(page.locator("body")).not.toContainText(
      /Sasha|Spring readers|Boats in the mist/,
    );
    await expect(page.getByRole("button", { name: "Join round" })).toBeHidden();
  } finally {
    await fresh.close();
    await admitted.close();
  }
});

test("the same browser returns to its reader while a matching name and cleared storage create separate readers", async ({
  page,
  browser,
}) => {
  await prepare(page);
  const link = await linkFor(page, 3);
  const first = await browser.newContext({
    viewport: { width: 360, height: 720 },
  });
  const other = await browser.newContext();
  try {
    const reader = await first.newPage();
    const requests: string[] = [];
    reader.on("request", (req) => {
      if (req.url().startsWith(SERVICE))
        requests.push(new URL(req.url()).pathname);
    });
    await join(reader, link, "Lee");
    await expect(reader.locator(".disclosure")).toContainText("Reading as Lee");
    await expect(reader.locator(".disclosure")).toContainText("Reader 1");
    expect(requests).toEqual(["/v1/general", "/v1/general", "/v1/reading"]);
    await reader.getByRole("button", { name: "Start reading" }).click();
    await expect(reader.getByRole("article")).toContainText(
      "Boats in the mist.",
    );
    await reader.getByRole("button", { name: "Next chapter" }).click();
    await expect(reader.getByRole("article")).toContainText("A dark sky.");
    const returning = await first.newPage();
    await returning.goto(link);
    await expect(returning.locator(".disclosure")).toContainText("Reader 1");
    await returning.getByRole("button", { name: "Continue reading" }).click();
    await expect(returning.getByRole("article")).toContainText("A dark sky.");
    const second = await other.newPage();
    await join(second, link, "Lee");
    await expect(second.locator(".disclosure")).toContainText("Reader 2");
    await reader.close();
    await returning.close();
    const cleared = await first.newPage();
    await cleared.goto(APP + "/beta-reader.html");
    await cleared.evaluate(async () => {
      localStorage.clear();
      for (const { name } of await indexedDB.databases())
        if (name)
          await new Promise<void>((resolve, reject) => {
            const remove = indexedDB.deleteDatabase(name);
            remove.onsuccess = () => resolve();
            remove.onerror = () => reject(remove.error);
          });
    });
    await join(cleared, link);
    await expect(cleared.locator(".disclosure")).toContainText(
      "Reading as Reader 3",
    );
    expect(await overflow(cleared)).toBeLessThanOrEqual(0);
    expect(await smallTargets(cleared)).toEqual([]);
    await page.reload();
    await expect(page.locator(".round-item")).toContainText("3 of 3 places");
  } finally {
    await first.close();
    await other.close();
  }
});

test("a lost admission response recovers in the same browser and each round keeps its own identity and place", async ({
  page,
  browser,
}) => {
  await prepare(page);
  const spring = await linkFor(page, 1);
  await publish(page, "Summer readers");
  const summer = await linkFor(page, 1);
  const context = await browser.newContext();
  try {
    const reader = await context.newPage();
    await reader.goto(spring);
    await reader.getByLabel("Display name").fill("April");
    await reader.route(
      SERVICE + "/v1/general",
      async (route) => {
        await route.fetch();
        await route.abort();
      },
      { times: 1 },
    );
    await reader.getByRole("button", { name: "Join round" }).click();
    await expect(reader.getByRole("alert")).toContainText("connection");
    await reader.getByRole("button", { name: "Check again" }).click();
    await expect(reader.locator(".disclosure")).toContainText(
      "Reading as April",
    );
    await reader.getByRole("button", { name: "Start reading" }).click();
    await reader.getByRole("button", { name: "Next chapter" }).click();
    await expect(reader.getByRole("article")).toContainText("A dark sky.");
    const second = await context.newPage();
    await join(second, summer, "June");
    await second.getByRole("button", { name: "Start reading" }).click();
    await expect(second.getByRole("article")).toContainText(
      "Boats in the mist.",
    );
    for (const [link, name, chapterText] of [
      [spring, "April", "A dark sky."],
      [summer, "June", "Boats in the mist."],
    ] as const) {
      const back = await context.newPage();
      await back.goto(link);
      await expect(back.locator(".disclosure")).toContainText(
        "Reading as " + name,
      );
      await back.getByRole("button", { name: "Continue reading" }).click();
      await expect(back.getByRole("article")).toContainText(chapterText);
    }
  } finally {
    await context.close();
  }
});
