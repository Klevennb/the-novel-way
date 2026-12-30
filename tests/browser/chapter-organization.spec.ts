import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";

test("keyboard chapter organization and trash recovery preserve writing and notes after reopening", async ({
  page,
}) => {
  await openBook(page);
  await page.getByLabel("Book title", { exact: true }).fill("Organized story");
  await page.getByRole("button", { name: "Create book", exact: true }).click();
  await page
    .getByLabel("Chapter text", { exact: true })
    .fill("Keep my writing");
  await page
    .getByRole("button", { name: "Add chapter note", exact: true })
    .click();
  await page.getByLabel("Note text", { exact: true }).fill("Keep my plan");
  await page.getByText("Organize chapters", { exact: true }).click();
  await page.getByLabel("New chapter title", { exact: true }).fill("Second");
  await page
    .getByRole("button", { name: "Create chapter", exact: true })
    .click();
  await page.getByLabel("Current chapter").selectOption({ label: "Second" });
  await page
    .getByRole("button", { name: "Move chapter up", exact: true })
    .focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByLabel("Current chapter").locator("option").first(),
  ).toHaveText("Second");
  await page
    .getByLabel("Chapter status", { exact: true })
    .selectOption("Complete");
  await page.getByLabel("Chapter word target (optional)").fill("25");
  await page
    .getByRole("button", { name: "Save chapter details", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Remove chapter", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Remove chapter", exact: true })
    .click();
  await expect(
    page.getByText(
      "Your manuscript has no chapters. Create a chapter or restore one from trash.",
      { exact: true },
    ),
  ).toBeVisible();
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.reload();
  await expect(page.locator("#ownership")).toHaveText(
    /This tab controls|Read-only/,
  );
  if (
    await page
      .getByRole("button", { name: "Take editing control", exact: true })
      .isVisible()
  ) {
    await page
      .getByRole("button", { name: "Take editing control", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Take control", exact: true })
      .click();
  }
  await page.getByText("Organize chapters", { exact: true }).click();
  await page
    .getByRole("button", { name: "Restore Chapter 1", exact: true })
    .click();
  await expect(page.getByLabel("Chapter text", { exact: true })).toHaveText(
    "Keep my writing",
  );
  await expect(page.getByLabel("Note text", { exact: true })).toHaveValue(
    "Keep my plan",
  );
  await page
    .getByRole("button", { name: "Restore Second", exact: true })
    .click();
  await page.getByLabel("Current chapter").selectOption({ label: "Second" });
  await expect(page.getByLabel("Chapter status", { exact: true })).toHaveValue(
    "Complete",
  );
  await expect(page.getByLabel("Chapter word target (optional)")).toHaveValue(
    "25",
  );
  await expect(page.getByRole("status")).toHaveText("Saved");
});

test("structural transactions roll back, retry without duplicate activity and preserve groups/trash in full backups", async ({
  page,
}) => {
  await openBook(page);
  const result = await page.evaluate(async () => {
    const repositoryPath = "/src/platform/browser/writing-repository.ts";
    const bookPath = "/src/features/book/index.ts";
    const backupPath = "/src/features/recovery/index.ts";
    const {
      BrowserWritingRepository,
    }: typeof import("../../src/platform/browser/writing-repository") =
      await import(repositoryPath);
    const {
      createWritingBook,
      WritingSession,
      orderedChapters,
      savedWritingBookSchema,
    }: typeof import("../../src/features/book") = await import(bookPath);
    const {
      encodeBackup,
      decodeBackup,
    }: typeof import("../../src/features/recovery") = await import(backupPath);
    const name = `chapter-structure-${crypto.randomUUID()}`;
    let interrupt = false;
    const repository = new BrowserWritingRepository(name, () => {
      if (interrupt) throw new Error("Interrupted structure transaction");
    });
    const ports = {
      id: () => crypto.randomUUID(),
      now: () => "2026-12-04T12:00:00.000Z",
    };
    const saved = await repository.create(createWritingBook("UTC", ports));
    const session = new WritingSession(saved, repository, ports);
    const first = session.activeChapter.id;
    session.edit("word ".repeat(2000).trim());
    const note = session.addNote();
    if (!note) throw new Error("Missing note");
    session.editNote(note, "Plan", "Preserve me");
    session.changeChapters({ kind: "create", title: "Second" });
    session.changeChapters({ kind: "create-group", title: "Act" });
    const groupId = session.state.book.groups[0]?.id;
    const second = orderedChapters(session.state.book)[1]?.id;
    if (!groupId || !second) throw new Error("Missing structure");
    session.changeChapters({ kind: "assign-group", id: first, groupId });
    session.changeChapters({ kind: "move", id: second, direction: "up" });
    await session.flush();
    const writingState = session.state;
    if (writingState.status !== "saved") throw new Error(writingState.error);
    const before = savedWritingBookSchema.parse(await repository.load());
    interrupt = true;
    session.changeChapters({ kind: "remove", id: first });
    await session.flush();
    const rolledBack =
      JSON.stringify(await repository.load()) === JSON.stringify(before);
    const retained =
      session.state.status === "failed" &&
      session.state.book.trash[0]?.chapter.id === first;
    interrupt = false;
    await session.flush();
    const deleted = savedWritingBookSchema.parse(await repository.load());
    const snapshot = { active: deleted, recovery: [] };
    const decoded = await decodeBackup(await encodeBackup(snapshot));
    const portable = JSON.stringify(decoded) === JSON.stringify(snapshot);
    const retry = await repository.save(before.revision, deleted.book);
    repository.close();
    const reopened = new BrowserWritingRepository(name);
    const loaded = savedWritingBookSchema.parse(await reopened.load());
    await reopened.claim({
      revision: loaded.revision,
      control: (await reopened.inspect()).control,
    });
    const recovery = new WritingSession(loaded, reopened, ports);
    recovery.changeChapters({ kind: "restore", id: first });
    await recovery.flush();
    const final = savedWritingBookSchema.parse(await reopened.load());
    await reopened.destroy();
    return {
      rolledBack,
      retained,
      portable,
      retry: retry.revision === deleted.revision,
      saved: recovery.state.status,
      order: orderedChapters(final.book).map((c) => c.title),
      notes: final.book.notes.map((n) => n.body),
      group: final.book.groups[0]?.chapterIds,
      first,
      adjustments: final.book.activity
        .filter((a) => a.kind !== "writing")
        .map((a) => a.after - a.before),
    };
  });
  expect(result).toMatchObject({
    rolledBack: true,
    retained: true,
    portable: true,
    retry: true,
    saved: "saved",
    order: ["Second", "Chapter 1"],
    notes: ["Preserve me"],
    adjustments: [-2000, 2000],
  });
  expect(result.group).toEqual([result.first]);
});

test("typed chapter details apply on leaving the field, assign acts, and support dragging", async ({
  page,
}) => {
  await openBook(page);
  await page.getByRole("button", { name: "Create book", exact: true }).click();
  await page.getByText("Organize chapters", { exact: true }).click();
  const chapterTitle = page.getByLabel("Chapter title", { exact: true });
  // A half-typed title or new chapter name never locks the page.
  await page.getByLabel("New chapter title", { exact: true }).fill("Unmade");
  await chapterTitle.fill("Renamed chapter");
  await expect(page.getByLabel("Current chapter")).toBeEnabled();
  // Leaving the field applies the title, and the recovery copy carries it.
  const downloading = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download recovery copy", exact: true })
    .click();
  const path = await (await downloading).path();
  if (!path) throw new Error("Missing recovery download");
  const { readFile } = await import("node:fs/promises");
  const draft = JSON.parse(await readFile(path, "utf8"));
  expect(draft.book.chapter.title).toBe("Renamed chapter");
  expect(draft.unprocessedChapterDetails).toMatchObject({
    newChapterTitle: "Unmade",
  });
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.getByLabel("New chapter title", { exact: true }).fill("");
  // A title that cannot be applied is named, and Discard restores it.
  await chapterTitle.fill("");
  await chapterTitle.press("Tab");
  await expect(page.getByText("Enter a chapter title.")).toBeVisible();
  await page
    .getByRole("button", { name: "Discard chapter details", exact: true })
    .click();
  await expect(chapterTitle).toHaveValue("Renamed chapter");
  await expect(chapterTitle).toBeFocused();
  await page
    .getByLabel("Chapter status", { exact: true })
    .selectOption("Drafting");
  await page.getByLabel("Chapter word target (optional)").fill("1");
  await page
    .getByRole("button", { name: "Save chapter details", exact: true })
    .click();
  await page
    .getByLabel("Chapter text", { exact: true })
    .fill("Longer than the target");
  await expect(page.getByLabel("Chapter status", { exact: true })).toHaveValue(
    "Drafting",
  );
  await page.getByLabel("New act title", { exact: true }).fill("Act one");
  await page.getByRole("button", { name: "Create act", exact: true }).click();
  await expect(
    page.getByText("Act one: No chapters yet", { exact: true }),
  ).toBeVisible();
  await page
    .getByLabel("Chapter act", { exact: true })
    .selectOption({ label: "Act one" });
  await page
    .getByLabel("New chapter title", { exact: true })
    .fill("Other chapter");
  await page
    .getByRole("button", { name: "Create chapter", exact: true })
    .click();
  const order = page.getByRole("list", {
    name: "Manuscript chapter order",
    exact: true,
  });
  await order
    .getByText("Other chapter", { exact: true })
    .dragTo(order.getByText("Renamed chapter", { exact: true }));
  await expect(
    page.getByLabel("Current chapter").locator("option").first(),
  ).toHaveText("Other chapter");
  await page
    .getByRole("button", { name: "Remove chapter", exact: true })
    .click();
  await expect(
    page.getByText("Act one: No chapters yet", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Restore Renamed chapter", exact: true })
    .click();
  await page
    .getByLabel("Current chapter")
    .selectOption({ label: "Renamed chapter" });
  await expect(page.getByLabel("Chapter act", { exact: true })).toHaveValue(
    /.+/,
  );
  await expect(page.getByLabel("Chapter text", { exact: true })).toHaveText(
    "Longer than the target",
  );
  await page.getByLabel("Chapter word target (optional)").fill("");
  await page
    .getByRole("button", { name: "Save chapter details", exact: true })
    .click();
  await page
    .getByLabel("Chapter act", { exact: true })
    .selectOption({ label: "No act" });
  await expect(page.getByRole("status")).toHaveText("Saved");
});
