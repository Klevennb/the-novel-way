import type { Page } from "@playwright/test";
import type { WritingChapter } from "../../src/features/book";
import type { Block } from "../../src/features/manuscript";
import { test, expect } from "./fixtures";
import {
  bookWith,
  chapter,
  decodablePicture,
  paragraph,
  replaceStoredBook,
  revisedBook,
  seedBook,
  withDatabase,
  withoutChapter,
} from "./reader-fixtures";

const picture = (id: string, assetId: string, caption: string): Block => ({
  id,
  kind: "picture",
  assetId,
  caption,
  alt: `${caption} picture`,
  decorative: false,
  width: "medium",
});

/** Everything a round must neither create nor change. */
const authoring = (page: Page) =>
  withDatabase(
    page,
    `const names = ["books","control","heads","library","reading","print"];
     const tx = db.transaction(names);
     return Promise.all(names.map(name => request(tx.objectStore(name).getAll())));`,
  );

/** Requests that could send data anywhere: anything but same-origin reads. */
function watchUploads(page: Page) {
  const sent: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (request.method() !== "GET" || url.origin !== "http://127.0.0.1:4173")
      sent.push(`${request.method()} ${url.origin}${url.pathname}`);
  });
  return sent;
}

const workflow = (page: Page) => page.locator("#beta-reading");
/** A chapter's checkbox; range menus name chapters the same way. */
const choice = (page: Page, label: string) =>
  page.locator(".round-chapter-list").getByLabel(label);
const contents = (page: Page) =>
  page.getByRole("navigation", { name: "Chapters in the preview" });

test("both entry points open one local preview of exactly the chosen chapters", async ({
  page,
}) => {
  const shown = await decodablePicture();
  const lost = await decodablePicture();
  const chapters: WritingChapter[] = [
    chapter("c1", "Harbour", [
      paragraph("c1-p", "Boats rocked at the quay."),
      picture("c1-pic", shown.metadata.id, "The quay"),
      { id: "c1-ph", kind: "picture-placeholder", description: "PRIVATE map" },
    ]),
    chapter("c2", "Storm", [
      paragraph("c2-p", "The gale arrived."),
      picture("c2-pic", lost.metadata.id, "Lost plate"),
    ]),
    {
      id: "c3",
      title: "Dawn",
      document: {
        version: 2,
        blocks: [
          {
            id: "c3-p",
            kind: "paragraph",
            runs: [
              { text: "Light returned.", marks: [] },
              { kind: "footnote", id: "fn", body: "Sunrise at six" },
            ],
          },
        ],
      },
    },
  ];
  await seedBook(
    page,
    bookWith(chapters, (book) => {
      book.notes.push({
        id: "n1",
        chapterId: "c2",
        title: "PRIVATE title",
        body: "PRIVATE storm note",
        anchor: { kind: "chapter" },
      });
    }),
    [shown, lost],
  );
  await withDatabase(
    page,
    `const tx = db.transaction("assets", "readwrite");
     await request(tx.objectStore("assets").delete(argument));`,
    lost.metadata.id,
  );
  await page.goto("/");
  await page.locator("#shelf a").last().click();
  const entry = new URL(page.url()).searchParams.get("entry");
  await expect(page.getByRole("link", { name: "Beta Reading" })).toBeVisible();
  const sent = watchUploads(page);

  await page.getByRole("link", { name: "Beta Reading" }).click();
  await expect(page).toHaveURL(`/beta-reading.html?entry=${entry}`);
  await expect(
    page.getByRole("heading", { name: "Beta Reading", level: 1 }),
  ).toBeVisible();
  await expect(page.locator(".round-defaults")).toContainText(
    "Private: only you and each reader",
  );
  await expect(page.locator(".round-defaults")).toContainText("Disabled:");
  await expect(page.locator("#round-summary")).toHaveText(
    "Readers would receive 3 chapters, 14 words, 2 pictures, 1 footnote.",
  );
  await expect(page.locator("#round-unavailable")).toContainText(
    "1 picture in this selection cannot be shown",
  );
  const before = await authoring(page);

  // Name the round and choose chapters with the keyboard alone.
  await page.getByLabel("Round name").focus();
  await page.keyboard.press("Tab");
  await expect(page.locator("#round-name-error")).toContainText(
    "Name the round",
  );
  await page.getByLabel("Round name").fill("Spring readers");
  await expect(page.locator("#round-name-error")).toBeHidden();
  await page.getByLabel("Whole manuscript").focus();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByLabel("Choose chapters")).toBeChecked();
  await expect(page.locator("#round-summary")).toHaveText(
    "Choose at least one chapter to preview what readers receive.",
  );
  await choice(page, "3. Dawn").focus();
  await page.keyboard.press("Space");
  await page
    .getByLabel("From", { exact: true })
    .selectOption({ label: "2. Storm" });
  await page
    .getByLabel("To", { exact: true })
    .selectOption({ label: "1. Harbour" });
  await page.getByRole("button", { name: "Add these chapters" }).press("Enter");
  await expect(choice(page, "1. Harbour")).toBeChecked();
  await choice(page, "1. Harbour").press("Space");
  await expect(page.locator("#round-summary")).toHaveText(
    "Readers would receive 2 chapters, 7 words, 1 picture, 1 footnote.",
  );
  await expect(contents(page).getByRole("button")).toHaveText([
    "Storm",
    "Dawn",
  ]);
  // The chapter already shown stays in view as the selection grows.
  const article = page.locator("#round-chapter");
  await expect(page.locator("#round-chapter-title")).toHaveText("Dawn");
  await expect(article).toContainText("Light returned.");
  await article.getByRole("button", { name: "Footnote 1" }).click();
  await expect(page.locator("#round-marker-fn")).toBeFocused();
  await expect(page.locator("#round-marker-fn")).toContainText(
    "Sunrise at six",
  );
  await contents(page).getByRole("button", { name: "Storm" }).press("Enter");
  await expect(page.locator("#round-chapter-title")).toBeFocused();
  await expect(article).toContainText("The gale arrived.");
  await expect(page.locator("#round-chapter-problems")).toContainText(
    "1 picture in this chapter cannot be shown",
  );
  await expect(page.locator("#round-unavailable")).toContainText(
    "1 picture in this selection",
  );
  const preview = await workflow(page).innerText();
  for (const excluded of ["PRIVATE", "Boats rocked", "The quay"])
    expect(preview).not.toContain(excluded);

  // Choosing and previewing stored nothing and claimed no editing control.
  expect(await authoring(page)).toEqual(before);
  await page.getByRole("button", { name: "Cancel" }).press("Enter");
  await expect(page).toHaveURL(`/writing.html?entry=${entry}`);

  await page.getByRole("link", { name: "Read book" }).click();
  await page.getByRole("link", { name: "Share with beta readers" }).click();
  await expect(page).toHaveURL(`/beta-reading.html?from=reader&entry=${entry}`);
  // Cancelling discarded the earlier draft.
  await expect(page.getByLabel("Round name")).toHaveValue("");
  await expect(page.getByLabel("Whole manuscript")).toBeChecked();
  await expect(page.locator("#round-chapter")).toContainText(
    "Boats rocked at the quay.",
  );
  await expect(
    page
      .locator("#round-chapter")
      .getByRole("img", { name: "The quay picture" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page).toHaveURL(`/reader.html?entry=${entry}`);
  expect(sent).toEqual([]);
});

test("explicit choices follow chapter identity through insertion, reordering and removal", async ({
  page,
}) => {
  const [harbour, storm, dawn] = [
    chapter("c1", "Harbour", [paragraph("c1-p", "Harbour text.")]),
    chapter("c2", "Storm", [paragraph("c2-p", "Storm text.")]),
    chapter("c3", "Dawn", [paragraph("c3-p", "Dawn text.")]),
  ];
  const inserted = chapter("c4", "Interlude", [paragraph("c4-p", "New.")]);
  const saved = bookWith([harbour, storm, dawn]);
  await seedBook(page, saved);
  await page.goto("/");
  const card = page.locator("#shelf a").last();
  const entry = new URL(
    (await card.getAttribute("href")) ?? "",
    "http://127.0.0.1:4173",
  ).searchParams.get("entry");
  await page.goto(`/beta-reading.html?entry=${entry}`);
  await page.getByLabel("Choose chapters").check();
  await choice(page, "1. Harbour").check();
  await choice(page, "3. Dawn").check();
  await expect(contents(page).getByRole("button")).toHaveText([
    "Harbour",
    "Dawn",
  ]);

  // A chapter inserted between two chosen chapters is not added.
  const withInsert = revisedBook(saved, [harbour, inserted, storm, dawn]);
  await replaceStoredBook(page, withInsert);
  await expect(choice(page, "2. Interlude")).not.toBeChecked();
  await expect(choice(page, "4. Dawn")).toBeChecked();
  await expect(contents(page).getByRole("button")).toHaveText([
    "Harbour",
    "Dawn",
  ]);
  // A whole-manuscript round includes it; the explicit choice comes back.
  await page.getByLabel("Whole manuscript").check();
  await expect(contents(page).getByRole("button")).toHaveText([
    "Harbour",
    "Interlude",
    "Storm",
    "Dawn",
  ]);
  await page.getByLabel("Choose chapters").check();
  await expect(contents(page).getByRole("button")).toHaveText([
    "Harbour",
    "Dawn",
  ]);

  // Reordering keeps the same chapters in the new manuscript order.
  const reordered = revisedBook(withInsert, [dawn, harbour, inserted, storm]);
  await replaceStoredBook(page, reordered);
  await expect(contents(page).getByRole("button")).toHaveText([
    "Dawn",
    "Harbour",
  ]);
  await expect(choice(page, "1. Dawn")).toBeChecked();

  // Removing a chosen chapter drops it and says so.
  await replaceStoredBook(page, withoutChapter(reordered, "c1"));
  await expect(contents(page).getByRole("button")).toHaveText(["Dawn"]);
  await expect(page.locator("#round-absent")).toContainText(
    "1 chosen chapter is no longer in the manuscript",
  );
  await expect(page.getByLabel("Round name")).toHaveValue("");
});

test("each library entry prepares its own copy", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(async () => {
    const path = "/tests/browser/entry-fixtures.ts";
    const { seedPageEntries }: typeof import("./entry-fixtures") = await import(
      path
    );
    await seedPageEntries();
  });
  await page.goto("/beta-reading.html?entry=entry-b");
  await expect(page.locator(".round-book-title")).toHaveText("Second");
  await expect(page.locator("#round-chapter")).toContainText(
    "Second copy only",
  );
  await expect(page.getByRole("link", { name: "Write" })).toHaveAttribute(
    "href",
    /writing\.html\?entry=entry-b$/,
  );
  await page.goto("/beta-reading.html?entry=entry-a");
  await expect(page.locator(".round-book-title")).toHaveText("First");
  await expect(page.locator("#round-chapter")).toContainText(
    "First manuscript",
  );
  await expect(page.locator("#round-chapter")).not.toContainText("Second");
});

test("a book without chapters explains that there is nothing to share", async ({
  page,
}) => {
  await seedBook(page, bookWith([]));
  await page.goto("/");
  await page.locator("#shelf a").last().click();
  await page.getByRole("link", { name: "Beta Reading" }).click();
  await expect(
    page.getByRole("heading", { name: "Nothing to share yet" }),
  ).toBeVisible();
  await expect(page.locator("#round-workflow")).toBeHidden();
  await expect(
    page.getByRole("link", { name: "Open the writing page" }),
  ).toHaveAttribute("href", /writing\.html\?entry=/);
});
