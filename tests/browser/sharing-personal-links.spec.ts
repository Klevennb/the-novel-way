import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { overflow, smallTargets } from "./accessibility-audit";
import {
  bookWith,
  chapter,
  decodablePicture,
  longChapter,
  paragraph,
  storedBook,
} from "./reader-fixtures";
import {
  activateAndEnable,
  APP,
  downloadKey,
  openSharing,
  SERVICE,
  watchService,
} from "./sharing-helpers";

test.use({ baseURL: APP, screenshot: "off" });

async function publish(page: Page) {
  const picture = await decodablePicture();
  const opening = chapter("c1", "Quay", [
    {
      id: "start",
      kind: "paragraph",
      runs: [
        { text: "At the water's edge.", marks: ["italic"] },
        { kind: "footnote", id: "f1", body: "The old harbour." },
      ],
    },
    {
      kind: "picture",
      id: "boats",
      assetId: picture.metadata.id,
      alt: "Two boats",
      caption: "By the quay",
      decorative: false,
      width: "medium",
    },
  ]);
  const saved = bookWith([
    { ...opening, document: { ...opening.document, version: 2 } },
    longChapter("c2", "Storm"),
    chapter("c3", "Private ending", [paragraph("unshared", "Secret text")]),
  ]);
  const { panel } = await openSharing(page, saved, [picture]);
  await activateAndEnable(panel);
  await downloadKey(page, panel);
  await page.getByLabel("Round name").fill("Spring");
  await page.getByLabel("Choose chapters").check();
  for (const label of ["1. Quay", "2. Storm"])
    await page.locator(".round-chapter-list").getByLabel(label).check();
  await page.getByRole("button", { name: "Review and publish…" }).click();
  await page
    .getByRole("button", { name: "Publish round", exact: true })
    .click();
  await expect(page.locator(".round-item-state")).toHaveText("Open");
}

async function invite(page: Page, name: string) {
  await page.getByRole("button", { name: "Invite reader…" }).click();
  const dialog = page.getByRole("dialog", { name: "Invite a reader" });
  await expect(dialog).toContainText("Spring");
  await expect(dialog).toContainText(
    /anyone with this link can read private conversations, submit feedback and withdraw it/i,
  );
  await dialog.getByLabel("Reader name").fill(name);
  await dialog.getByRole("button", { name: "Create personal link" }).click();
  const field = dialog.getByLabel("Personal link", { exact: true });
  await expect(field).toBeFocused();
  const link = await field.inputValue();
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  return link;
}

test("an author can retry a lost invitation and copy a private link only from its dialog", async ({
  page,
}) => {
  await publish(page);
  const before = await storedBook(page);
  await page.route(
    `${SERVICE}/v1/books/*/rounds/*/readers`,
    async (route) => {
      await route.fetch();
      await route.abort();
    },
    { times: 1 },
  );
  await page.getByRole("button", { name: "Invite reader…" }).click();
  const dialog = page.getByRole("dialog");
  const create = dialog.getByRole("button", { name: "Create personal link" });
  await dialog.getByLabel("Reader name").fill("  ");
  await create.click();
  await expect(dialog.getByRole("alert")).toContainText("Enter a name");
  await dialog.getByLabel("Reader name").fill("Rowan");
  await create.click();
  await expect(dialog.getByRole("alert")).toContainText("try again");
  await create.click();
  const field = dialog.getByLabel("Personal link", { exact: true });
  await expect(field).toBeFocused();
  const url = new URL(await field.inputValue());
  expect(url.origin).toBe(APP);
  expect(url.search).toBe("");
  expect(url.hash.length).toBe(44);
  await page.keyboard.press("Escape");
  await expect(page.locator(".round-item")).toContainText("1 reader invited");
  expect(await page.locator("body").innerHTML()).not.toContain(url.hash);
  expect(await storedBook(page)).toEqual(before);
  await page.reload();
  await expect(page.locator(".round-item")).toContainText("1 reader invited");
  await invite(page, "Lee");
  await expect(page.locator(".round-item")).toContainText("2 readers invited");
});

async function read(page: Page, link: string, name: string) {
  await page.goto(link);
  await expect(
    page.getByText(`Reading as ${name}`, { exact: true }),
  ).toBeVisible();
  await expect(page.locator("body")).toContainText(
    /anyone with this link can read private conversations, submit feedback and withdraw it/i,
  );
  await expect(page.locator("body")).toContainText("Progress private");
  expect(new URL(page.url()).hash).toBe("");
  await page
    .getByRole("button", { name: /Start reading|Continue reading/ })
    .click();
  await expect(page.getByRole("article")).toBeVisible();
}

test("the same personal link works on two devices, with local settings and separate reading places", async ({
  page,
  browser,
}) => {
  await publish(page);
  const link = await invite(page, "Rowan");
  await expect(page.locator(".round-item")).toContainText("1 reader invited");
  const second = await invite(page, "Lee");
  const phone = await browser.newContext({
    viewport: { width: 360, height: 720 },
  });
  const laptop = await browser.newContext();
  try {
    const reader = await phone.newPage();
    const sent = watchService(reader);
    const requests: string[] = [];
    reader.on("request", (request) => requests.push(request.url()));
    await read(reader, link, "Rowan");
    await expect(reader.getByRole("img", { name: "Two boats" })).toBeVisible();
    await expect(reader.locator("em")).toHaveText("At the water's edge.");
    await expect(reader.locator("body")).not.toContainText(
      /Private ending|Secret text|Bookshelf|Write|Share with beta readers/,
    );
    await expect(reader.getByRole("link")).toHaveCount(0);
    expect(await overflow(reader)).toBeLessThanOrEqual(0);
    expect(await smallTargets(reader)).toEqual([]);
    const marker = reader.getByRole("button", { name: "Footnote 1" });
    await marker.press("Enter");
    await expect(reader.getByRole("dialog")).toContainText("The old harbour.");
    await reader.keyboard.press("Escape");
    await expect(marker).toBeFocused();
    await reader.getByRole("button", { name: "Privacy & sharing" }).click();
    const privacy = reader.getByRole("dialog");
    await expect(privacy).toContainText("No closing date");
    await expect(privacy).toContainText(/withdraw/i);
    await expect(privacy).toContainText(/screenshots/);
    await reader.keyboard.press("Escape");
    await reader.getByRole("button", { name: "Reading settings" }).click();
    await reader.getByLabel("Text size (px)").fill("26");
    await reader.getByRole("button", { name: "Done" }).click();
    await reader.getByRole("button", { name: "Contents" }).press("Enter");
    await expect(
      reader.getByRole("button", { name: "Quay", exact: true }),
    ).toBeFocused();
    await reader.keyboard.press("Tab");
    await reader.keyboard.press("Enter");
    await expect(
      reader.getByRole("heading", { name: "Storm", exact: true }),
    ).toBeFocused();
    await reader
      .locator('[data-block-id="c2-p20"]')
      .evaluate((node) => node.scrollIntoView({ block: "center" }));
    expect(
      sent.every((path) =>
        /^GET \/v1\/reading(\/parts\/[a-f0-9]{64})?$/.test(path),
      ),
    ).toBe(true);
    expect(
      requests.some(
        (url) =>
          url.includes(new URL(link).hash.slice(1)) || /\.pdf\b/i.test(url),
      ),
    ).toBe(false);
    const other = await laptop.newPage();
    await read(other, link, "Rowan");
    await expect(other.getByRole("article", { name: "Quay" })).toHaveCSS(
      "font-size",
      "20px",
    );
    await reader.close();
    const returning = await phone.newPage();
    await read(returning, link, "Rowan");
    await expect(returning.getByRole("article", { name: "Storm" })).toHaveCSS(
      "font-size",
      "26px",
    );
    await expect(
      returning.locator('[data-block-id="c2-p20"]'),
    ).toBeInViewport();
    await read(returning, second, "Lee");
    await expect(returning.getByRole("article", { name: "Quay" })).toHaveCSS(
      "font-size",
      "20px",
    );
    expect(
      await returning.evaluate(() => JSON.stringify(localStorage)),
    ).not.toContain(new URL(link).hash.slice(1));
  } finally {
    await phone.close();
    await laptop.close();
  }
});

test("an outage keeps the loaded chapter, then checks access before retrieving more and clears a closed round", async ({
  page,
  browser,
}) => {
  await publish(page);
  const link = await invite(page, "Rowan");
  const device = await browser.newContext();
  try {
    const reader = await device.newPage();
    const sent = watchService(reader);
    await read(reader, link, "Rowan");
    const image = reader.getByRole("img", { name: "Two boats" });
    await expect(image).toBeVisible();
    const next = reader.getByRole("button", { name: "Next chapter" });
    await expect(next).toBeEnabled();
    const before = sent.length;
    await device.setOffline(true);
    await expect(reader.getByText(/Connection lost/)).toBeVisible();
    await expect(next).toBeDisabled();
    await expect(image).toBeVisible();
    await reader.keyboard.press("ArrowRight");
    await expect(reader.getByRole("article")).toContainText(
      "At the water's edge.",
    );
    expect(sent).toHaveLength(before);
    await device.setOffline(false);
    await expect(next).toBeEnabled();
    expect(sent.slice(before)).toEqual(["GET /v1/reading"]);
    await reader.keyboard.press("ArrowRight");
    await expect(reader.getByRole("article", { name: "Storm" })).toBeVisible();
    await device.setOffline(true);
    await expect(reader.getByText(/Connection lost/)).toBeVisible();
    await page.getByRole("button", { name: "Close round…" }).click();
    await page
      .getByRole("button", { name: "Close round", exact: true })
      .click();
    await expect(page.locator(".round-item-state")).toHaveText("Closed");
    const closing = sent.length;
    await device.setOffline(false);
    await expect(reader.getByRole("alert")).toContainText(
      "This round is closed",
    );
    expect(sent.slice(closing)).toEqual(["GET /v1/reading"]);
    await expect(reader.locator("body")).not.toContainText(
      /Rowan|Storm|Spring|Quay|Paragraph/,
    );
    await reader.goto(link);
    await expect(reader.getByRole("alert")).toContainText(
      "This round is closed",
    );
    await reader.goto(`${APP}/beta-reader.html#${"A".repeat(43)}`);
    await expect(reader.getByRole("alert")).toContainText(
      "personal link is invalid",
    );
    await expect(reader.locator("body")).not.toContainText(
      /Rowan|Storm|Spring|Quay|Paragraph/,
    );
  } finally {
    await device.close();
  }
});

test("a picture interrupted in flight is retried only after checking the invitation", async ({
  page,
  browser,
}) => {
  await publish(page);
  const link = await invite(page, "Rowan");
  const device = await browser.newContext();
  try {
    const reader = await device.newPage();
    let parts = 0;
    let release: (() => void) | undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await reader.route(`${SERVICE}/v1/reading/parts/*`, async (route) => {
      if (++parts !== 2) return route.continue();
      await held;
      await route.abort();
    });
    const sent = watchService(reader);
    await read(reader, link, "Rowan");
    await expect.poll(() => parts).toBe(2);
    await device.setOffline(true);
    await expect(reader.getByText(/Connection lost/)).toBeVisible();
    release?.();
    await expect(reader.locator(".reader-picture-error")).toBeVisible();
    const before = sent.length;
    await device.setOffline(false);
    await expect(reader.getByRole("img", { name: "Two boats" })).toBeVisible();
    expect(sent[before]).toBe("GET /v1/reading");
  } finally {
    await device.close();
  }
});
