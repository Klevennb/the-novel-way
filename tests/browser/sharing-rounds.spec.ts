import type { Locator, Page } from "@playwright/test";
import type { SavedWritingBook } from "../../src/features/book";
import type { Block } from "../../src/features/manuscript";
import type { PictureAsset } from "../../src/features/media";
import { RELEASE_WIDTHS, overflow, smallTargets } from "./accessibility-audit";
import { expect, test } from "./fixtures";
import {
  bookWith,
  chapter,
  decodablePicture,
  paragraph,
  replaceStoredBook,
  revisedBook,
  storedBook,
  withoutChapter,
} from "./reader-fixtures";
import {
  activateAndEnable,
  APP,
  downloadKey,
  acknowledge,
  openSharing,
  SERVICE,
  status,
  watchService,
} from "./sharing-helpers";

test.use({ baseURL: APP });

const picture = (id: string, assetId: string): Block => ({
  id,
  kind: "picture",
  assetId,
  caption: "The quay at dusk",
  alt: "Boats under a red sky",
  decorative: false,
  width: "medium",
});

async function illustratedBook(): Promise<{
  saved: SavedWritingBook;
  quay: PictureAsset;
}> {
  const quay = await decodablePicture();
  const saved = bookWith([
    chapter("c1", "Harbour", [
      paragraph("c1-p", "Boats rocked at the quay."),
      picture("c1-pic", quay.metadata.id),
    ]),
    chapter("c2", "Storm", [paragraph("c2-p", "The gale arrived at night.")]),
  ]);
  return { saved, quay };
}

/** Requests that change rounds on the service. */
const roundWrites = (sent: string[]) =>
  sent.filter((line) => /\/rounds\//.test(line) && !line.startsWith("GET"));

const dashboard = (page: Page) =>
  page.getByRole("region", { name: "Your rounds" });
const roundItem = (page: Page, name: string) =>
  dashboard(page)
    .locator(".round-item")
    .filter({
      has: page.getByRole("heading", { name, exact: true }),
    });
const confirmation = (page: Page) =>
  page.getByRole("region", { name: "Confirm what you're publishing" });

async function sharedBook(page: Page) {
  const { saved, quay } = await illustratedBook();
  const { panel, entry } = await openSharing(page, saved, [quay]);
  await activateAndEnable(panel);
  const key = await downloadKey(page, panel);
  await expect(dashboard(page)).toContainText("no beta reading rounds yet");
  return { saved, panel, entry, key };
}

async function review(page: Page, name: string) {
  await page.getByLabel("Round name").fill(name);
  await page.getByRole("button", { name: "Review and publish…" }).click();
  await expect(confirmation(page)).toBeVisible();
}

async function publish(page: Page, name: string) {
  await review(page, name);
  await confirmation(page)
    .getByRole("button", { name: "Publish round" })
    .click();
  await expect(dashboard(page).getByRole("status")).toHaveText(
    new RegExp(`“${name}” is published`),
  );
}

/** Open a round's copy as the service holds it. */
async function viewCopy(page: Page, item: Locator) {
  await item.getByRole("button", { name: "View published copy" }).click();
  const copy = page.getByRole("region", { name: /^Published copy:/ });
  await expect(
    copy.getByRole("navigation", { name: "Chapters in the published copy" }),
  ).toBeVisible();
  return copy;
}

test("an author confirms, publishes and closes rounds that later writing never changes", async ({
  page,
}) => {
  const sent = watchService(page);
  const { saved } = await sharedBook(page);

  // Reviewing shows the exact copy, its readers and permissions; going back sends nothing.
  await review(page, "Spring readers");
  const confirm = confirmation(page);
  await expect(confirm.getByRole("heading")).toBeFocused();
  await expect(confirm).toContainText("Spring readers");
  await expect(confirm.getByRole("listitem")).toHaveText(["Harbour", "Storm"]);
  await expect(confirm).toContainText("2 chapters, 14 words, 1 picture");
  await expect(confirm).toContainText("Nobody can read this round");
  await expect(confirm).toContainText("Feedback is private");
  await expect(confirm).toContainText("PDFs are disabled");
  await confirm.getByRole("button", { name: "Back to editing" }).click();
  await expect(confirm).toBeHidden();
  await expect(
    page.getByRole("button", { name: "Review and publish…" }),
  ).toBeFocused();
  expect(roundWrites(sent)).toEqual([]);

  await publish(page, "Spring readers");
  await expect(dashboard(page).getByRole("status")).toBeFocused();
  // The round, then each missing part, then one publication.
  expect(
    roundWrites(sent).map((line) =>
      line
        .replace(/\/v1\/books\/[^/]+\/rounds\/[^/]+/, "")
        .replace(/[0-9a-f]{64}$/, "…"),
    ),
  ).toEqual([
    "PUT ",
    "PUT /parts/…",
    "PUT /parts/…",
    "PUT /parts/…",
    "POST /publication",
  ]);
  await expect(page.getByLabel("Round name")).toHaveValue("");
  const spring = roundItem(page, "Spring readers");
  await expect(spring).toContainText("Open");
  await expect(spring).toContainText("Version 1, published");
  await expect(spring).toContainText("2 chapters, 14 words, 1 picture");
  await expect(spring).toContainText("Readers: none invited yet");

  // A second round runs alongside it, with its own name and copy.
  await page.getByLabel("Choose chapters").check();
  await page.locator(".round-chapter-list").getByLabel("2. Storm").check();
  await publish(page, "Storm only");
  await expect(dashboard(page).locator(".round-item h3")).toHaveText([
    "Spring readers",
    "Storm only",
  ]);
  // Names tell rounds apart, so a published name can't be reused.
  await page.getByLabel("Round name").fill("spring readers ");
  await page.getByRole("button", { name: "Review and publish…" }).click();
  await expect(page.locator("#round-name-error")).toContainText(
    "already has this name",
  );
  await expect(page.getByLabel("Round name")).toBeFocused();

  // Rewriting and reordering chapters, then removing the one with the
  // picture, leave the published copy exactly as it was.
  const [harbour] = [saved.book.chapter];
  if (!harbour) throw new Error("The book has no first chapter.");
  const rewritten = revisedBook(saved, [
    chapter("c2", "Storm", [paragraph("c2-p", "Rewritten storm.")]),
    harbour,
  ]);
  await replaceStoredBook(page, withoutChapter(rewritten, "c1"));
  await expect(
    page
      .getByRole("navigation", { name: "Chapters in the preview" })
      .getByRole("button"),
  ).toHaveText(["Storm"]);
  const copy = await viewCopy(page, spring);
  await expect(copy.getByRole("heading", { level: 2 })).toBeFocused();
  await expect(copy).toContainText(
    "Changes you make to your book afterwards don't change it.",
  );
  const chapters = copy.getByRole("navigation", {
    name: "Chapters in the published copy",
  });
  await expect(chapters.getByRole("button")).toHaveText(["Harbour", "Storm"]);
  await expect(copy.locator(".round-text")).toContainText(
    "Boats rocked at the quay.",
  );
  const image = copy.getByRole("img", { name: "Boats under a red sky" });
  await expect(image).toBeVisible();
  expect(
    await image.evaluate((node: HTMLImageElement) => node.naturalWidth),
  ).toBe(120);
  await expect(page.locator("#round-preview")).toBeHidden();
  await copy.getByRole("button", { name: "Back to your preview" }).click();
  await expect(page.locator("#round-preview")).toBeVisible();
  await expect(
    spring.getByRole("button", { name: "View published copy" }),
  ).toBeFocused();

  // Closing is explicit, explains what ends, and touches nothing else.
  const before = await storedBook(page);
  await spring.getByRole("button", { name: "Close round…" }).click();
  const warning = spring.getByRole("group", { name: "Close Spring readers" });
  await expect(warning).toContainText(
    "including readers withdrawing feedback they sent",
  );
  await expect(warning.getByRole("paragraph").first()).toBeFocused();
  await warning.getByRole("button", { name: "Keep it open" }).click();
  await expect(spring).toContainText("Open");
  await spring.getByRole("button", { name: "Close round…" }).click();
  await warning.getByRole("button", { name: "Close round" }).click();
  await expect(dashboard(page).getByRole("status")).toHaveText(
    /“Spring readers” is closed/,
  );
  await expect(spring.locator(".round-item-state")).toHaveText("Closed");
  await expect(spring).toContainText(
    "Readers have no access; you keep this record and can reopen it.",
  );
  await expect(
    spring.getByRole("button", { name: "Close round…" }),
  ).toHaveCount(0);
  await expect(
    roundItem(page, "Storm only").locator(".round-item-state"),
  ).toHaveText("Open");
  expect(await storedBook(page)).toEqual(before);
  // The author's record stays available after closing.
  const closed = await viewCopy(page, spring);
  await expect(closed.locator(".round-text")).toContainText(
    "Boats rocked at the quay.",
  );

  for (const width of RELEASE_WIDTHS) {
    await page.setViewportSize({ width, height: 800 });
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    expect(await smallTargets(page)).toEqual([]);
  }
});

test("a copy that changed after review is shown again instead of published", async ({
  page,
}) => {
  const sent = watchService(page);
  const { saved } = await sharedBook(page);
  await review(page, "Fresh eyes");
  await expect(confirmation(page)).toContainText("14 words");

  // Another tab edits the book while the confirmation is open.
  await replaceStoredBook(
    page,
    revisedBook(saved, [
      chapter("c1", "Harbour", [
        paragraph("c1-p", "A brand new opening line here."),
      ]),
      chapter("c2", "Storm", [paragraph("c2-p", "The gale arrived at night.")]),
    ]),
  );
  await confirmation(page)
    .getByRole("button", { name: "Publish round" })
    .click();
  await expect(page.locator("#round-publish-status")).toHaveText(
    /Your book changed after you reviewed this copy, so nothing was uploaded/,
  );
  await expect(confirmation(page)).toContainText("2 chapters, 11 words");
  expect(roundWrites(sent)).toEqual([]);

  // Publishing the copy now shown sends that copy, not the earlier one.
  await confirmation(page)
    .getByRole("button", { name: "Publish round" })
    .click();
  await expect(dashboard(page).getByRole("status")).toHaveText(/is published/);
  const copy = await viewCopy(page, roundItem(page, "Fresh eyes"));
  await expect(copy.locator(".round-text")).toContainText(
    "A brand new opening line here.",
  );
  await expect(copy.locator(".round-text")).not.toContainText("Boats rocked");
});

test("an interrupted upload stays invisible, then finishes or is discarded", async ({
  page,
  browser,
}) => {
  const { key } = await sharedBook(page);

  // The connection drops while parts are uploading.
  let allowed = 1;
  await page.route(`${SERVICE}/v1/books/*/rounds/*/parts/*`, async (route) => {
    if (allowed-- > 0) return route.continue();
    return route.abort("failed");
  });
  await review(page, "Interrupted");
  await confirmation(page)
    .getByRole("button", { name: "Publish round" })
    .click();
  await expect(page.locator("#round-publish-status")).toHaveText(
    /can't be reached right now.*Readers can't see any of this round/,
  );
  await expect(confirmation(page)).toBeVisible();
  await page.unrouteAll();
  // Retrying finishes the same round: there is still only one.
  await confirmation(page)
    .getByRole("button", { name: "Publish round" })
    .click();
  await expect(dashboard(page).getByRole("status")).toHaveText(
    /“Interrupted” is published/,
  );
  await expect(dashboard(page).locator(".round-item")).toHaveCount(1);

  // Another upload breaks and the page is reloaded before it can finish.
  await page.route(`${SERVICE}/v1/books/*/rounds/*/parts/*`, (route) =>
    route.abort("failed"),
  );
  await review(page, "Abandoned");
  await confirmation(page)
    .getByRole("button", { name: "Publish round" })
    .click();
  await expect(page.locator("#round-publish-status")).toHaveText(
    /can't be reached/,
  );
  await page.unrouteAll();
  await page.reload();
  const stuck = roundItem(page, "Abandoned");
  await expect(stuck.locator(".round-item-state")).toHaveText(
    "Upload not finished",
  );
  await expect(stuck).toContainText("readers can't see any of it");
  await expect(
    stuck.getByRole("button", { name: "View published copy" }),
  ).toHaveCount(0);
  await stuck
    .getByRole("button", { name: "Discard unfinished upload" })
    .click();
  await expect(dashboard(page).getByRole("status")).toHaveText(
    /unfinished upload of “Abandoned” was discarded/,
  );
  await expect(dashboard(page).locator(".round-item h3")).toHaveText([
    "Interrupted",
  ]);

  // A fresh browser, recovering the book with its key, sees the published round.
  const laptop = await browser.newContext({ baseURL: APP });
  const other = await laptop.newPage();
  // Its copy of the book has no pictures at all.
  const recovered = await openSharing(
    other,
    bookWith([chapter("c2", "Storm", [paragraph("c2-p", "Only text here.")])]),
  );
  await acknowledge(recovered.panel);
  await recovered.panel.getByLabel("Book recovery key file").setInputFiles(key);
  await recovered.panel
    .getByRole("button", { name: "Recover this book" })
    .click();
  await expect(status(recovered.panel)).toHaveText(
    /You now control this book's rounds/,
  );
  const copy = await viewCopy(other, roundItem(other, "Interrupted"));
  await expect(copy.locator(".round-text")).toContainText(
    "Boats rocked at the quay.",
  );
  // Its picture comes from the service, though this browser never had it.
  await expect(
    copy.getByRole("img", { name: "Boats under a red sky" }),
  ).toBeVisible();
  await laptop.close();
});

test("a round's parts cannot be fetched without the book's grant", async ({
  page,
}) => {
  await sharedBook(page);
  const parts: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/parts/") && request.method() === "GET")
      parts.push(request.url());
  });
  await publish(page, "Guarded");
  await viewCopy(page, roundItem(page, "Guarded"));
  const [partUrl] = parts;
  if (!partUrl) throw new Error("No part was read.");
  const anonymous = await page.request.get(partUrl);
  expect(anonymous.status()).toBe(401);
  expect(anonymous.headers()["cache-control"]).toBe("private, no-store");
  expect(await anonymous.text()).not.toContain("Boats");
  // The page's own reads carry the grant only in a header, never in the URL.
  expect(partUrl).not.toMatch(/[?#]/);
});
