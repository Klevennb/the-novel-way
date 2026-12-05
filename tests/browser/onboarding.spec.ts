import { test, expect } from "./fixtures";

test("guided onboarding resumes, creates three acts, edits guidance and metadata, and reopens", async ({
  page,
}) => {
  await page.goto("/writing.html");
  await page
    .getByLabel("Book title", { exact: true })
    .fill("Across the valley");
  await page.getByLabel("Author name (optional)").fill("A Writer");
  await page.getByLabel("Guided three-act outline", { exact: true }).check();
  await page.getByLabel("Set a writing goal").check();
  await expect(page.getByLabel("Target words")).toHaveValue("50000");
  await page.reload();
  await expect(page.getByLabel("Book title", { exact: true })).toHaveValue(
    "Across the valley",
  );
  await expect(
    page.getByLabel("Guided three-act outline", { exact: true }),
  ).toBeChecked();
  await page.getByRole("button", { name: "Create book", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Across the valley", exact: true }),
  ).toBeVisible();
  const chapters = page.getByLabel("Current chapter");
  await expect(chapters.locator("option")).toHaveCount(9);
  await expect(chapters.locator("optgroup")).toHaveCount(3);
  await chapters.selectOption({ label: "Chapter 4" });
  await expect(page.getByLabel("Note text", { exact: true })).toHaveValue(
    /Act II/,
  );
  await page
    .getByLabel("Note text", { exact: true })
    .fill("My private chapter plan");
  await page
    .getByLabel("Chapter text", { exact: true })
    .fill("A new path opens.");
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.getByLabel("Book title", { exact: true }).fill("The far valley");
  await page.getByRole("button", { name: "Save book details" }).click();
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "The far valley", exact: true }),
  ).toBeVisible();
  await chapters.selectOption({ label: "Chapter 4" });
  await expect(page.getByLabel("Chapter text", { exact: true })).toHaveValue(
    "A new path opens.",
  );
  await expect(page.getByLabel("Note text", { exact: true })).toHaveValue(
    "My private chapter plan",
  );
  await chapters.selectOption({ label: "Chapter 1" });
  await expect(page.getByLabel("Chapter text", { exact: true })).toHaveValue(
    "",
  );
});

test("onboarding creation is atomic for all templates and competing submissions preserve one whole book", async ({
  page,
}) => {
  await page.goto("/writing.html");
  const result = await page.evaluate(async () => {
    const repositoryPath = "/src/platform/browser/writing-repository.ts";
    const bookPath = "/src/features/book/index.ts";
    const {
      BrowserWritingRepository,
    }: typeof import("../../src/platform/browser/writing-repository") =
      await import(repositoryPath);
    const {
      createStartingBook,
      orderedChapters,
      savedWritingBookSchema,
    }: typeof import("../../src/features/book") = await import(bookPath);
    const ports = {
      id: () => crypto.randomUUID(),
      now: () => "2026-12-04T12:00:00.000Z",
    };
    const outcomes = [];
    for (const template of ["blank", "light", "three-act"] as const) {
      const name = `onboarding-${crypto.randomUUID()}`;
      let interrupt = true;
      const first = new BrowserWritingRepository(name, () => {
        if (interrupt) throw new Error("Interrupted creation");
      });
      const second = new BrowserWritingRepository(name);
      const book = createStartingBook(
        { title: "Preserved book", author: "Writer", template, goal: null },
        "UTC",
        ports,
      );
      await first.create(book).catch(() => undefined);
      const absent = await first.load();
      interrupt = false;
      const attempts = await Promise.allSettled([
        first.create(book),
        second.create(book),
      ]);
      const saved = savedWritingBookSchema.parse(await first.load());
      first.close();
      second.close();
      const reopened = new BrowserWritingRepository(name);
      const persisted = savedWritingBookSchema.parse(await reopened.load());
      outcomes.push({
        absent,
        successes: attempts.filter((item) => item.status === "fulfilled")
          .length,
        chapters: orderedChapters(persisted.book).length,
        intact: JSON.stringify(persisted) === JSON.stringify(saved),
        notes: persisted.book.notes.length,
      });
      await reopened.destroy();
    }
    return outcomes;
  });
  expect(result).toEqual([
    { absent: null, successes: 1, chapters: 1, intact: true, notes: 0 },
    { absent: null, successes: 1, chapters: 6, intact: true, notes: 6 },
    { absent: null, successes: 1, chapters: 9, intact: true, notes: 9 },
  ]);
});

test("invalid goals and failed creation retain editable setup for retry", async ({
  page,
}) => {
  await page.goto("/writing.html");
  await page
    .getByLabel("Book title", { exact: true })
    .fill("My retained setup");
  await page.getByLabel("Light chapter outline", { exact: true }).check();
  await page.getByLabel("Set a writing goal").check();
  await page.getByLabel("Start date", { exact: true }).fill("2026-12-04");
  await page.getByLabel("End date", { exact: true }).fill("2026-12-03");
  await page.getByRole("button", { name: "Create book", exact: true }).click();
  await expect(page.locator("#app [role=alert]")).toContainText(
    "valid start/end dates",
  );
  await page.getByLabel("End date", { exact: true }).fill("2027-01-02");
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add = function (
      ...args: Parameters<IDBObjectStore["add"]>
    ) {
      if (this.name === "books") {
        IDBObjectStore.prototype.add = original;
        throw new DOMException("Injected failure", "QuotaExceededError");
      }
      return original.apply(this, args);
    };
  });
  await page.getByRole("button", { name: "Create book", exact: true }).click();
  await expect(page.locator("#app [role=alert]")).toContainText(
    "Could not create",
  );
  await expect(page.getByLabel("Book title", { exact: true })).toHaveValue(
    "My retained setup",
  );
  await page.reload();
  await expect(page.getByLabel("Book title", { exact: true })).toHaveValue(
    "My retained setup",
  );
  await page.getByLabel("Set a writing goal").uncheck();
  await page.getByRole("button", { name: "Create book", exact: true }).click();
  await expect(
    page.getByLabel("Current chapter").locator("option"),
  ).toHaveCount(6);
  await expect(
    page.getByText("No writing goal. Daily writing activity is still tracked."),
  ).toBeVisible();
});

test("unsaved metadata remains available to recovery and blocks replacement", async ({
  page,
}) => {
  await page.goto("/writing.html");
  await page.getByRole("button", { name: "Create book", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.getByLabel("Book title", { exact: true }).fill("   ");
  await page.getByLabel("Author name (optional)").fill("Retained author draft");
  await page.getByRole("button", { name: "Save book details" }).click();
  await expect(page.locator("#book-details [role=alert]")).toContainText(
    "Your entered details are retained",
  );
  await page.getByRole("button", { name: "Download full backup" }).click();
  await expect(page.locator("#backup-error")).toContainText(
    "Save or download your unsaved draft",
  );
  const downloading = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download recovery copy", exact: true })
    .click();
  const download = await downloading;
  const file = await download.path();
  if (!file) throw new Error("Missing recovery");
  const { readFile } = await import("node:fs/promises");
  const copy = JSON.parse(await readFile(file, "utf8"));
  expect(copy.unprocessedMetadata).toEqual({
    title: "   ",
    author: "Retained author draft",
  });
  expect(copy.book.title).toBe("My book");
  await page.getByLabel("Book title", { exact: true }).fill("Accepted title");
  await page.getByRole("button", { name: "Save book details" }).click();
  await expect(page.getByRole("status")).toHaveText("Saved");
  await expect(
    page.getByRole("heading", { name: "Accepted title", exact: true }),
  ).toBeVisible();
});

test("unavailable setup storage keeps the live form usable and explains draft limits", async ({
  page,
}) => {
  await page.addInitScript(() => {
    for (const method of ["getItem", "setItem", "removeItem"] as const) {
      const original = Storage.prototype[method];
      Object.defineProperty(Storage.prototype, method, {
        configurable: true,
        value: function (this: Storage, ...args: string[]) {
          if (this === sessionStorage)
            throw new DOMException(
              "Setup storage unavailable",
              "SecurityError",
            );
          return Reflect.apply(original, this, args);
        },
      });
    }
  });
  await page.goto("/writing.html");
  await page
    .getByLabel("Book title", { exact: true })
    .fill("Live setup survives");
  await expect(page.locator("[data-draft-message]")).toContainText(
    "Leave this tab open",
  );
  await page.getByRole("button", { name: "Create book", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Live setup survives", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("status")).toHaveText("Saved");
});
