import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";

declare global {
  interface Window {
    noteCommandHarness: {
      render(): void;
      allow(): void;
      recovery(): unknown;
      unsafe(): boolean;
    };
    noteWritingHarness: {
      flush(): Promise<void>;
      downloaded: string;
      unsafe(): boolean;
    };
  }
}

test("rejected note commands preserve raw input across refresh and expose it to recovery", async ({
  page,
}) => {
  await openBook(page);
  await page.evaluate(async () => {
    const path = "/src/features/notes/index.ts";
    const { mountChapterNotesView }: typeof import("../../src/features/notes") =
      await import(path);
    const root = document.createElement("section");
    root.id = "command-recovery";
    document.body.append(root);
    const note: import("../../src/features/notes").ChapterNote = {
      id: "note-id",
      chapterId: "chapter-id",
      title: "Saved title",
      body: "Saved body",
      anchor: { kind: "chapter" },
    };
    let reject = true;
    const view = mountChapterNotesView(root, {
      read: () => ({
        notes: [structuredClone(note)],
        editable: true,
        status: "saved",
        canUndo: false,
        hasPictures: false,
      }),
      add: () => undefined,
      addPassage: () => undefined,
      reattach: () => false,
      addPicture: () => undefined,
      reattachPicture: () => false,
      reveal: () => {},
      remove: () => {},
      undo: () => undefined,
      scheduleSave: () => {},
      edit: (_id, title, body) => {
        if (reject) throw new Error("Command rejected");
        note.title = title;
        note.body = body;
      },
    });
    window.noteCommandHarness = {
      render: view.render,
      allow: () => {
        reject = false;
      },
      recovery: view.recoveryDraft,
      unsafe: view.hasUnsafeWork,
    };
  });
  const root = page.locator("#command-recovery");
  const body = root.getByRole("textbox", { name: "Note text", exact: true });
  await body.fill("A rejected private draft");
  await page.evaluate(() => window.noteCommandHarness.render());
  await expect(body).toHaveValue("A rejected private draft");
  expect(await page.evaluate(() => window.noteCommandHarness.unsafe())).toBe(
    true,
  );
  expect(
    await page.evaluate(() => window.noteCommandHarness.recovery()),
  ).toEqual({
    id: "note-id",
    chapterId: "chapter-id",
    title: "Saved title",
    body: "A rejected private draft",
  });
  await expect(
    root.getByRole("button", { name: "Add chapter note" }),
  ).toBeDisabled();
  await page.evaluate(() => window.noteCommandHarness.allow());
  await body.fill("A corrected private draft");
  expect(await page.evaluate(() => window.noteCommandHarness.unsafe())).toBe(
    false,
  );
  await page.evaluate(() => window.noteCommandHarness.render());
  await expect(body).toHaveValue("A corrected private draft");
});

test("writing navigation and recovery include rejected raw notes even after the save queue settles", async ({
  page,
}) => {
  await openBook(page);
  await page.evaluate(async () => {
    const bookPath = "/src/features/book/index.ts";
    const repositoryPath = "/src/platform/browser/writing-repository.ts";
    const {
      createWritingBook,
      EditingWorkspace,
      mountWritingView,
    }: typeof import("../../src/features/book") = await import(bookPath);
    const {
      BrowserWritingRepository,
    }: typeof import("../../src/platform/browser/writing-repository") =
      await import(repositoryPath);
    const ports = {
      id: () => crypto.randomUUID(),
      now: () => "2026-12-04T12:00:00.000Z",
    };
    const databaseName = `note-command-${crypto.randomUUID()}`;
    const repository = new BrowserWritingRepository(databaseName);
    const picturesPath = "/src/platform/browser/picture-library.ts";
    const {
      BrowserPictureLibrary,
    }: typeof import("../../src/platform/browser/picture-library") =
      await import(picturesPath);
    const pictures = new BrowserPictureLibrary(databaseName);
    await repository.create(createWritingBook("UTC", ports));
    const workspace = await EditingWorkspace.open(repository, ports);
    workspace.session.addNote();
    await workspace.session.flush();
    const root = document.createElement("main");
    root.setAttribute("aria-label", "Test writing workspace");
    document.body.append(root);
    const view = mountWritingView(
      root,
      workspace,
      {
        download: (value) => {
          window.noteWritingHarness.downloaded = value;
        },
        navigate: () => {},
      },
      pictures,
    );
    // A failed application subscriber propagates through the public command.
    // The second test covers the writing view's guard/recovery composition;
    // the first covers rejection before application state can accept the text.
    let rejecting = true;
    workspace.session.subscribe(() => {
      if (rejecting) {
        rejecting = false;
        throw new Error("Subscriber rejected the update");
      }
    });
    window.noteWritingHarness = {
      downloaded: "",
      flush: () => workspace.session.flush(),
      unsafe: view.hasUnsafeWork,
    };
  });
  const body = page.getByRole("textbox", { name: "Note text", exact: true });
  await body.fill("Raw notes must be included in recovery");
  await page.evaluate(() => window.noteWritingHarness.flush());
  await expect(page.getByRole("status")).toHaveText("Save failed");
  await expect(page.locator("#save-announcement")).toContainText(
    "Note changes could not be saved",
  );
  await expect(page.locator("#notes-region [role=alert]")).toBeEmpty();
  expect(await page.evaluate(() => window.noteWritingHarness.unsafe())).toBe(
    true,
  );
  await page
    .getByRole("main", { name: "Test writing workspace" })
    .getByRole("link", { name: "Bookshelf" })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Keep your writing before leaving" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Stay here", exact: true }).click();
  await page
    .getByRole("button", { name: "Download recovery copy", exact: true })
    .click();
  const recovery = JSON.parse(
    await page.evaluate(() => window.noteWritingHarness.downloaded),
  );
  expect(recovery.unprocessedNotes.body).toBe(
    "Raw notes must be included in recovery",
  );
  await body.fill("Accepted note");
  await expect(page.locator("#save-announcement")).toHaveText("Changes saved.");
});
