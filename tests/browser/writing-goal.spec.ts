import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";
import { bookWith, chapter, paragraph, seedBook } from "./reader-fixtures";

test("create, explicitly revise and remove a goal without changing saved writing", async ({
  page,
}) => {
  await page.clock.install({ time: new Date("2026-12-10T12:00:00.000Z") });
  await openBook(page);
  await page.getByRole("button", { name: "Create book", exact: true }).click();
  await page.getByLabel("Goal target words", { exact: true }).fill("10");
  await page.getByLabel("Goal start date", { exact: true }).fill("2026-12-10");
  await page.getByLabel("Goal end date", { exact: true }).fill("2026-12-12");
  await expect(page.locator("[data-goal-summary]")).toContainText(
    "suggested target: 4 words",
  );
  await page
    .getByLabel("Chapter text", { exact: true })
    .fill("One two three four five six");
  await expect(page.getByRole("status")).toHaveText("Saved");
  await expect(page.locator("[data-goal-summary]")).toContainText(
    "suggested target: 4 words",
  );
  await page
    .getByRole("button", { name: "Recalculate daily target", exact: true })
    .click();
  await expect(page.locator("[data-goal-summary]")).toContainText(
    "suggested target: 2 words",
  );
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page
    .getByRole("link", { name: "Writing progress", exact: true })
    .click();
  await expect(page.locator("#progress-goal-pace")).toContainText(
    "suggested target: 2 words",
  );
  await page.reload();
  await expect(page.locator("#progress-goal-pace")).toContainText(
    "suggested target: 2 words",
  );
  await page.getByRole("link", { name: "Write", exact: true }).click();
  // The page that left no longer exists, so returning edits at once.
  await expect(page.locator("#access-notice")).toHaveAttribute(
    "data-access",
    "editable",
  );
  await page
    .getByRole("button", { name: "Remove writing goal", exact: true })
    .click();
  await expect(page.getByRole("status")).toHaveText("Saved");
  await expect(page.locator("[data-goal-summary]")).toContainText(
    "No writing goal",
  );
  await expect(page.getByLabel("Chapter text", { exact: true })).toHaveText(
    "One two three four five six",
  );
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    ),
  ).toBeLessThanOrEqual(0);
  await page
    .locator("#writing-goal")
    .screenshot({ path: test.info().outputPath("writing-goal-phone.png") });
});

test("midnight refresh and reopening keep calendar targets in the book's timezone", async ({
  page,
}) => {
  await page.clock.install({ time: new Date("2026-03-09T04:59:50.000Z") });
  const saved = bookWith(
    [chapter("c1", "Beginning", [paragraph("p1", "one two three four")])],
    (book) => {
      book.reportingTimeZone = "America/Chicago";
      book.goal = { target: 10, start: "2026-03-08", end: "2026-03-09" };
      for (const operation of book.activity) {
        operation.occurredAt = "2026-03-08T12:00:00.000Z";
        operation.date = "2026-03-08";
      }
    },
  );
  await seedBook(page, saved);
  await openBook(page, "progress");
  await expect(page.locator("#progress-goal-pace")).toContainText(
    "suggested target: 5 words",
  );
  await page.clock.fastForward(20_000);
  await expect(page.locator("#progress-goal-pace")).toContainText(
    "suggested target: 6 words",
  );
  await page.reload();
  await expect(page.locator("#progress-goal-pace")).toContainText(
    "suggested target: 6 words",
  );
  await page.clock.fastForward(24 * 60 * 60 * 1000);
  await expect(page.locator("#progress-goal-pace")).toContainText(
    "6 words remain after",
  );
  await expect(
    page.getByRole("link", { name: "Set or revise writing goal" }),
  ).toHaveAttribute("href", /writing\.html\?entry=.+#writing-goal$/);
});

test("an invalid goal draft stays visible and is protected by navigation and recovery", async ({
  page,
}) => {
  await openBook(page);
  await page.getByRole("button", { name: "Create book", exact: true }).click();
  await page.getByLabel("Goal target words", { exact: true }).fill("50");
  await page.getByLabel("Goal start date", { exact: true }).fill("2026-12-12");
  await page.getByLabel("Goal end date", { exact: true }).fill("2026-12-10");
  await expect(page.locator("[data-goal-pending]")).toContainText(
    "The end date must be on or after the start date.",
  );
  // The save bar names the waiting form instead of claiming Saved.
  await expect(page.locator("#save-status")).toHaveText("Unsaved");
  await expect(page.locator("#save-pending")).toContainText(
    "Writing goal not saved yet.",
  );
  await page
    .getByRole("link", { name: "Writing progress", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /cancel|keep writing|stay/i })
    .click();
  const download = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download recovery copy", exact: true })
    .click();
  const copy = await download;
  const stream = await copy.createReadStream();
  if (!stream) throw new Error("Missing recovery download");
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  const recovered = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  expect(recovered.unprocessedMetadata.goal).toMatchObject({
    target: "50",
    start: "2026-12-12",
    end: "2026-12-10",
  });
  await expect(
    page.getByLabel("Goal target words", { exact: true }),
  ).toHaveValue("50");
});
