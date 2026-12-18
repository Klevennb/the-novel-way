import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";
import {
  bookWith,
  chapter,
  paragraph,
  seedBook,
  withoutChapter,
  replaceStoredBook,
  storedBook,
  withDatabase,
} from "./reader-fixtures";

const sample = () => {
  const saved = bookWith([
    {
      ...chapter("c1", "Arrival", [paragraph("p1", "One two three")]),
      status: "Revising",
      wordTarget: 10,
    },
    chapter("c2", "Departure", [paragraph("p2", "Four five")]),
  ]);
  for (const operation of saved.book.activity) {
    operation.date = "2026-12-08";
    operation.occurredAt = "2026-12-08T12:00:00.000Z";
  }
  return withoutChapter(saved, "c2");
};

test("saved progress shows negative growth, labeled structural history, chapter targets and equivalent chart/table values", async ({
  page,
}) => {
  await page.clock.install({ time: new Date("2026-12-09T12:00:00.000Z") });
  const saved = sample();
  await seedBook(page, saved);
  const beforeReading = await storedBook(page);
  await openBook(page, "progress");
  await expect(page.locator("#progress-total")).toHaveText("3");
  await expect(page.locator("#progress-today")).toHaveText("-2");
  await expect(page.locator("#progress-goal")).toContainText("No writing goal");
  const chapters = page.getByRole("table", {
    name: "Chapter progress",
    exact: true,
  });
  await expect(chapters.getByRole("row").nth(1)).toHaveText(
    /Arrival.*3.*Revising.*10/,
  );
  await expect(chapters).not.toContainText("Departure");
  const daily = page.getByRole("table", { name: "Daily growth", exact: true });
  await expect(daily.getByRole("row").nth(1)).toHaveText(
    /2026-12-08.*\+5.*0.*\+5/,
  );
  await expect(daily.getByRole("row").nth(2)).toHaveText(
    /2026-12-09.*0.*-2.*-2/,
  );
  await expect(
    page.getByRole("table", { name: "Chapter activity by date", exact: true }),
  ).toContainText("Chapter removed (structural adjustment)");
  await expect(
    page.getByRole("table", { name: "Chapter activity by date", exact: true }),
  ).toContainText("Departure");
  await expect(
    page.getByRole("img", { name: /Daily net growth/ }),
  ).toBeVisible();
  expect(
    Number(await page.locator(".growth-negative").getAttribute("width")),
  ).toBeGreaterThan(0);
  expect(await storedBook(page)).toEqual(beforeReading);
  await page.screenshot({
    path: test.info().outputPath("progress.png"),
    fullPage: true,
  });
});

test("refresh follows restored content at the same revision and resumes after a cached-page return", async ({
  page,
}) => {
  const saved = sample();
  await seedBook(page, saved);
  await openBook(page, "progress");
  await expect(page.locator("#progress-total")).toHaveText("3");
  const replacement = bookWith([
    chapter("new", "Replacement", [
      paragraph("new-p", "A different saved passage"),
    ]),
  ]);
  replacement.book.id = saved.book.id;
  replacement.revision = saved.revision;
  await page.evaluate(() =>
    dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true })),
  );
  await replaceStoredBook(page, replacement);
  await page.evaluate(() =>
    dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })),
  );
  await expect(page.locator("#progress-total")).toHaveText("4");
  await expect(
    page.getByRole("table", { name: "Chapter progress", exact: true }),
  ).toContainText("Replacement");
});

test("empty history, absent book and unreadable data have useful non-destructive states", async ({
  page,
}) => {
  await page.goto("/progress.html");
  await expect(
    page.getByRole("link", { name: "Start New Novel" }),
  ).toBeVisible();
  await seedBook(page, bookWith([chapter("c1", "Beginning", [])]));
  await openBook(page, "progress");
  await expect(page.locator("#progress-no-history")).toBeVisible();
  await expect(page.locator("#progress-total")).toHaveText("0");
  await expect(page.locator("#progress-chart svg")).toHaveCount(0);
  await withDatabase(
    page,
    `const head = await request(db.transaction("heads").objectStore("heads").get("active")); const tx = db.transaction("books", "readwrite"); await request(tx.objectStore("books").put({ id: head.datasetId, payload: { revision: 0, book: { schemaVersion: 999 } } }));`,
  );
  await expect(page.locator("#progress-title")).toHaveText(
    "This book needs recovery",
  );
  await expect(
    page.getByRole("link", { name: "Write", exact: true }),
  ).toBeVisible();
});

test("a progress load failure explains retry without touching saved writing", async ({
  page,
}) => {
  await page.goto("/");
  const result = await page.evaluate(async () => {
    const path = "/src/features/progress/index.ts";
    const { mountProgressView }: typeof import("../../src/features/progress") =
      await import(path);
    const root = document.createElement("div");
    document.body.append(root);
    let fail = true;
    const view = mountProgressView(root, {
      load: async () => {
        if (fail) throw new Error("Storage unavailable");
        return null;
      },
      now: () => "2026-12-10T12:00:00.000Z",
    });
    await view.refresh();
    const error = root.querySelector("#progress-error")?.textContent;
    fail = false;
    root.querySelector<HTMLButtonElement>("#progress-retry")?.click();
    await view.refresh();
    const recovered = root.querySelector("#progress-title")?.textContent;
    view.dispose();
    root.remove();
    return { error, recovered };
  });
  expect(result.error).toContain("Check storage permissions and retry");
  expect(result.recovered).toBe("No book yet");
});

test("progress fits a phone and its tables remain keyboard reachable", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seedBook(page, sample());
  await openBook(page, "progress");
  await expect(page.locator("#progress-total")).toHaveText("3");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    ),
  ).toBeLessThanOrEqual(0);
  await page.getByRole("region", { name: "Daily growth", exact: true }).focus();
  await expect(
    page.getByRole("region", { name: "Daily growth", exact: true }),
  ).toBeFocused();
});

test("a failed refresh labels last-known figures and recovers without replacing their history", async ({
  page,
}) => {
  await openBook(page, "progress");
  const result = await page.evaluate(async (saved) => {
    const path = "/src/features/progress/index.ts";
    const { mountProgressView }: typeof import("../../src/features/progress") =
      await import(path);
    const root = document.createElement("div");
    document.body.append(root);
    let fail = false;
    const view = mountProgressView(root, {
      load: async () => {
        if (fail) throw new Error("Unavailable");
        return saved;
      },
      now: () => "2026-12-09T12:00:00.000Z",
    });
    await view.refresh();
    fail = true;
    await view.refresh();
    const error = root.querySelector("#progress-error")?.textContent;
    const words = root.querySelector("#progress-total")?.textContent;
    fail = false;
    await view.refresh();
    const cleared = root.querySelector<HTMLElement>("#progress-error")?.hidden;
    view.dispose();
    root.remove();
    return { error, words, cleared };
  }, sample());
  expect(result.words).toBe("3");
  expect(result.error).toContain("last successfully read saved writing");
  expect(result.cleared).toBe(true);
});

test("writing navigation opens progress through the existing saved-work boundary", async ({
  page,
}) => {
  await openBook(page);
  await page.getByRole("button", { name: "Create book" }).click();
  await page
    .getByRole("textbox", { name: "Chapter text", exact: true })
    .fill("One two three four");
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page
    .getByRole("link", { name: "Writing progress", exact: true })
    .click();
  await expect(page).toHaveURL(/\/progress\.html\?entry=[^#]+$/);
  await expect(page.locator("#progress-total")).toHaveText("4");
  await page.getByRole("link", { name: "Write", exact: true }).click();
  await expect(
    page.getByRole("textbox", { name: "Chapter text", exact: true }),
  ).toContainText("One two three four");
});

test("an optional goal is displayed without invented streak or finish forecasts", async ({
  page,
}) => {
  const saved = bookWith([chapter("c1", "Beginning", [])], (book) => {
    book.goal = { target: 50000, start: "2026-12-01", end: "2026-12-31" };
  });
  await seedBook(page, saved);
  await openBook(page, "progress");
  await expect(page.locator("#progress-goal")).toHaveText(
    "Writing goal: 50,000 words, 2026-12-01 to 2026-12-31.",
  );
  await expect(page.locator("#progress-data")).not.toContainText(
    /streak|finish date/i,
  );
});
