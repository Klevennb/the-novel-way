import { openBook } from "./book-navigation";
import type { Page } from "@playwright/test";
import { test, expect } from "./fixtures";

type Failure = "editor" | "session";

declare global {
  interface Window {
    failedEditorCheck: {
      downloaded: string;
      remote(editable: boolean): void;
      saved(): Promise<string>;
      unsafe(): boolean;
    };
  }
}

const failureHeading = (page: Page) =>
  page.getByRole("heading", { name: "The editor could not be displayed" });

async function downloadRecoveryCopy(page: Page) {
  await page
    .getByRole("button", { name: "Download recovery copy", exact: true })
    .click();
  return page.evaluate(() => JSON.parse(window.failedEditorCheck.downloaded));
}

/** Mounts a writing view whose next "Rejected draft" edit fails once. */
async function openFailingEditor(page: Page, failure: Failure) {
  await openBook(page);
  await expect(
    page.getByRole("heading", { name: "Begin your book" }),
  ).toBeVisible();
  await page.evaluate(async (failure) => {
    const bookPath = "/src/features/book/index.ts";
    const editorPath = "/src/features/manuscript/session.ts";
    const repositoryPath = "/src/platform/browser/writing-repository.ts";
    const {
      createWritingBook,
      EditingWorkspace,
      WritingSession,
      mountWritingView,
    }: typeof import("../../src/features/book") = await import(bookPath);
    const {
      EditorSession,
    }: typeof import("../../src/features/manuscript/session") = await import(
      editorPath
    );
    const {
      BrowserWritingRepository,
    }: typeof import("../../src/platform/browser/writing-repository") =
      await import(repositoryPath);
    const ports = {
      id: () => crypto.randomUUID(),
      now: () => "2026-12-05T12:00:00.000Z",
    };
    const databaseName = `failed-editor-${crypto.randomUUID()}`;
    const repository = new BrowserWritingRepository(databaseName);
    const picturesPath = "/src/platform/browser/picture-library.ts";
    const {
      BrowserPictureLibrary,
    }: typeof import("../../src/platform/browser/picture-library") =
      await import(picturesPath);
    const pictures = new BrowserPictureLibrary(databaseName);
    const book = createWritingBook("UTC", ports);
    const saved = await repository.create(book);
    const workspace = await EditingWorkspace.open(repository, ports);
    const root = document.querySelector<HTMLElement>("#app");
    if (!root) throw new Error("Missing root");
    const view = mountWritingView(
      root,
      workspace,
      {
        download: (text) => {
          window.failedEditorCheck.downloaded = text;
        },
        navigate: () => {},
      },
      pictures,
    );
    if (failure === "editor") {
      const read = EditorSession.prototype.read;
      EditorSession.prototype.read = function () {
        const value = read.call(this);
        if (JSON.stringify(value.document).includes("Rejected draft")) {
          EditorSession.prototype.read = read;
          throw new Error("Injected editor conversion failure");
        }
        return value;
      };
    } else {
      const edit = workspace.session.editDocument.bind(workspace.session);
      workspace.session.editDocument = () => {
        workspace.session.editDocument = edit;
        throw new Error("Injected session edit failure");
      };
    }
    window.failedEditorCheck = {
      downloaded: "",
      unsafe: view.hasUnsafeWork,
      saved: async () => JSON.stringify(await repository.load()),
      remote: (editable) => {
        const remote = new WritingSession(saved, repository, ports);
        remote.edit("Remote committed prose");
        workspace.session.observe(
          { revision: 2, book: remote.state.book },
          editable,
        );
      },
    };
  }, failure);
  await page.getByLabel("Chapter text", { exact: true }).fill("Rejected draft");
  await expect(failureHeading(page)).toBeVisible();
}

for (const failure of ["editor", "session"] as const)
  for (const editable of [false, true])
    test(`a ${failure}-rejected draft survives ${editable ? "an editable" : "a read-only"} remote refresh and a refused retry`, async ({
      page,
    }) => {
      await openFailingEditor(page, failure);
      const before = await downloadRecoveryCopy(page);
      expect(JSON.stringify(before)).toContain("Rejected draft");
      await page.evaluate(
        (value) => window.failedEditorCheck.remote(value),
        editable,
      );
      await page
        .getByRole("button", { name: "Retry editor", exact: true })
        .click();
      await expect(failureHeading(page)).toBeVisible();
      const after = await downloadRecoveryCopy(page);
      expect(await page.evaluate(() => window.failedEditorCheck.unsafe())).toBe(
        true,
      );
      if (failure === "editor")
        expect(after.unprocessedEditor).toEqual(before.unprocessedEditor);
      else {
        expect(after.unprocessedText).toBe("Rejected draft");
        expect(after.unprocessedDocument).toEqual(before.unprocessedDocument);
      }
      expect(JSON.stringify(after.book)).toContain("Remote committed prose");
    });

for (const failure of ["editor", "session"] as const)
  test(`retrying after a ${failure} failure applies and autosaves the draft`, async ({
    page,
  }) => {
    await openFailingEditor(page, failure);
    await page
      .getByRole("button", { name: "Retry editor", exact: true })
      .click();
    await expect(failureHeading(page)).toBeHidden();
    await expect(page.getByLabel("Chapter text", { exact: true })).toHaveText(
      "Rejected draft",
    );
    await expect(page.locator("#save-status")).toHaveText("Saved");
    expect(
      await page.evaluate(() => window.failedEditorCheck.saved()),
    ).toContain("Rejected draft");
  });
