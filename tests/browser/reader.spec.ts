import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";
import {
  bookWith,
  chapter,
  decodablePicture,
  paragraph,
  seedBook,
  withDatabase,
} from "./reader-fixtures";

const SECRETS = [
  "Only the author reads this",
  "Excerpt of private context",
  "Act I: Show your character",
  "Act One",
  "Revising",
  "Drafting",
  "Map of the harbour",
];

test("renders formatted manuscript content and pictures without any private material", async ({
  page,
}) => {
  const picture = await decodablePicture();
  const saved = bookWith(
    [
      {
        ...chapter("c1", "Arrival", [
          {
            id: "h1",
            kind: "heading",
            level: 1,
            runs: [{ text: "Harbour", marks: [] }],
          },
          {
            id: "p1",
            kind: "paragraph",
            runs: [
              { text: "Rain fell on ", marks: [] },
              { text: "Ålesund", marks: ["italic"] },
              { text: " and ", marks: [] },
              { text: "the roofs", marks: ["bold"] },
              { text: ".", marks: [] },
            ],
          },
          {
            id: "q1",
            kind: "quotation",
            runs: [{ text: "Hold fast.", marks: [] }],
          },
          { id: "sb", kind: "scene-break" },
          {
            id: "pic",
            kind: "picture",
            assetId: picture.metadata.id,
            caption: "The old light",
            alt: "A lighthouse on a cliff",
            decorative: false,
            width: "medium",
          },
          {
            id: "ph",
            kind: "picture-placeholder",
            description: "Map of the harbour",
          },
          paragraph("p2", "Morning came."),
        ]),
        status: "Revising",
      },
      {
        ...chapter("c2", "Departure", [paragraph("p3", "They left.")]),
        status: "Drafting",
      },
    ],
    (book) => {
      book.groups = [{ id: "g1", title: "Act One", chapterIds: ["c1"] }];
      book.notes = [
        {
          id: "n1",
          chapterId: "c1",
          title: "Starting guidance",
          body: "Act I: Show your character in a familiar setting.",
          anchor: { kind: "chapter" },
        },
        {
          id: "n2",
          chapterId: "c1",
          title: "Private",
          body: "Only the author reads this",
          anchor: {
            kind: "range",
            from: { blockId: "p1", offset: 0 },
            to: { blockId: "p1", offset: 4 },
            excerpt: "Rain",
            context: {
              before: "",
              after: " fell on Excerpt of private context",
            },
          },
        },
        {
          id: "n3",
          chapterId: "c1",
          title: "",
          body: "Only the author reads this too",
          anchor: { kind: "picture", blockId: "pic" },
        },
      ];
    },
  );
  await seedBook(page, saved, [picture]);
  await openBook(page, "reader");

  const article = page.getByRole("article");
  await expect(
    article.getByRole("heading", { level: 2, name: "Arrival" }),
  ).toBeVisible();
  await expect(article.getByRole("heading", { level: 3 })).toHaveText(
    "Harbour",
  );
  await expect(article.locator("em")).toHaveText("Ålesund");
  await expect(article.locator("strong")).toHaveText("the roofs");
  await expect(article.locator("blockquote")).toHaveText("Hold fast.");
  await expect(article.getByRole("separator")).toHaveCount(1);
  const image = article.getByRole("img", { name: "A lighthouse on a cliff" });
  await expect(image).toBeVisible();
  await expect
    .poll(() =>
      image.evaluate(
        (item) =>
          item instanceof HTMLImageElement &&
          item.complete &&
          item.naturalWidth === 120 &&
          item.src.startsWith("blob:"),
      ),
    )
    .toBe(true);
  await expect(article.locator("figcaption")).toHaveText("The old light");
  await expect(page.locator("#reader-problems")).toBeHidden();
  const contents = page.getByRole("navigation", { name: "Contents" });
  await expect(contents.getByRole("button")).toHaveText([
    "Arrival",
    "Departure",
  ]);

  // Privacy is asserted over everything rendered, including hidden text.
  for (const shown of [
    await page.locator("body").innerText(),
    await page.locator("body").textContent(),
    await page.content(),
  ])
    for (const secret of SECRETS) expect(shown).not.toContain(secret);
  await page.getByRole("button", { name: "Next chapter: Departure" }).click();
  await expect(
    article.getByRole("heading", { level: 2, name: "Departure" }),
  ).toBeFocused();
  for (const secret of SECRETS)
    expect(await page.content()).not.toContain(secret);
});

test("shows omitted pictures as captions and explains missing or damaged picture files", async ({
  page,
}) => {
  const missing = await decodablePicture(40, 30);
  const damaged = await decodablePicture(50, 30);
  const omitted = {
    name: "boats.png",
    mediaType: "image/png" as const,
    size: 10,
    width: 4,
    height: 3,
    sha256: "a".repeat(64),
  };
  const picture = (id: string, caption: string) => ({
    id,
    kind: "picture" as const,
    caption,
    alt: `Alt ${id}`,
    decorative: false,
    width: "small" as const,
  });
  const saved = bookWith([
    chapter("c1", "Pictures", [
      paragraph("p1", "Before."),
      { ...picture("o1", "Low tide"), omitted },
      { ...picture("o2", ""), omitted },
      { ...picture("m1", ""), assetId: missing.metadata.id },
      { ...picture("d1", "Dusk"), assetId: damaged.metadata.id },
      paragraph("p2", "After."),
    ]),
  ]);
  await seedBook(page, saved, [missing, damaged]);
  await withDatabase(
    page,
    `const tx = db.transaction("assets", "readwrite");
     const store = tx.objectStore("assets");
     await request(store.delete(argument.missing));
     const row = await request(store.get(argument.damaged));
     row.display = new Uint8Array([1, 2, 3, 4]).buffer;
     await request(store.put(row));`,
    { missing: missing.metadata.id, damaged: damaged.metadata.id },
  );
  await openBook(page, "reader");
  const article = page.getByRole("article");
  const captionOnly = article.locator(".reader-picture--caption-only");
  await expect(captionOnly).toHaveCount(1);
  await expect(captionOnly).toHaveText("Low tide");
  await expect(captionOnly.locator("img")).toHaveCount(0);
  await expect(article).not.toContainText("boats.png");
  await expect(article).not.toContainText("Alt o1");
  await expect(article.locator('[data-block-id="m1"]')).toContainText(
    "missing from this browser",
  );
  await expect(article.locator('[data-block-id="d1"]')).toContainText(
    "damaged",
  );
  await expect(article.locator('[data-block-id="d1"] figcaption')).toHaveText(
    "Dusk",
  );
  await expect(page.locator("#reader-problems")).toHaveText(
    /2 pictures in this chapter cannot be shown/,
  );
  await expect(article.getByRole("img")).toHaveCount(0);
});
