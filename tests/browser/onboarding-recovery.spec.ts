import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";

declare global {
  interface Window {
    proseRecovery: {
      bookId: string;
      chapterId: string;
      downloaded: string;
      unsafe(): boolean;
      replace(changeBookId: boolean): void;
    };
  }
}

for (const changeBookId of [true, false])
  test(`a rejected prose draft cannot be retargeted after replacing ${changeBookId ? "the book" : "its chapter"}`, async ({
    page,
  }) => {
    await openBook(page);
    await expect(
      page.getByRole("heading", { name: "Begin your book" }),
    ).toBeVisible();
    await page.evaluate(async () => {
      const bookPath = "/src/features/book/index.ts";
      const repositoryPath = "/src/platform/browser/writing-repository.ts";
      const {
        createStartingBook,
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
      const databaseName = `failed-prose-${crypto.randomUUID()}`;
      const repository = new BrowserWritingRepository(databaseName);
      const picturesPath = "/src/platform/browser/picture-library.ts";
      const {
        BrowserPictureLibrary,
      }: typeof import("../../src/platform/browser/picture-library") =
        await import(picturesPath);
      const pictures = new BrowserPictureLibrary(databaseName);
      const book = createStartingBook(
        { title: "Story", author: "", template: "three-act", goal: null },
        "UTC",
        ports,
      );
      await repository.create(book);
      const workspace = await EditingWorkspace.open(repository, ports);
      const chapter = book.remainingChapters[2];
      if (!chapter) throw new Error("Missing chapter");
      workspace.session.selectChapter(chapter.id);
      const edit = workspace.session.editDocument.bind(workspace.session);
      workspace.session.editDocument = () => {
        throw new Error("Editor command rejected");
      };
      const root = document.querySelector<HTMLElement>("#app");
      if (!root) throw new Error("Missing root");
      const view = mountWritingView(
        root,
        workspace,
        {
          download: (value) => {
            window.proseRecovery.downloaded = value;
          },
          navigate: () => {},
        },
        pictures,
      );
      window.proseRecovery = {
        bookId: book.id,
        chapterId: chapter.id,
        downloaded: "",
        unsafe: view.hasUnsafeWork,
        replace: (changeBookId) => {
          const replacement = createStartingBook(
            {
              title: "A replaced book",
              author: "",
              template: "blank",
              goal: null,
            },
            "UTC",
            ports,
          );
          if (!changeBookId) replacement.id = book.id;
          workspace.session.observe({ revision: 1, book: replacement }, true);
          workspace.session.editDocument = edit;
        },
      };
      await repository.destroy();
    });
    await page
      .getByLabel("Chapter text", { exact: true })
      .fill("Preserve my fourth chapter draft");
    await expect(
      page.getByRole("heading", { name: "The editor could not be displayed" }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Download recovery copy", exact: true })
      .click();
    const result = await page.evaluate(() => ({
      copy: JSON.parse(window.proseRecovery.downloaded),
      chapterId: window.proseRecovery.chapterId,
      bookId: window.proseRecovery.bookId,
      unsafe: window.proseRecovery.unsafe(),
    }));
    expect(result.unsafe).toBe(true);
    expect(result.copy.unprocessedText).toBe(
      "Preserve my fourth chapter draft",
    );
    expect(result.copy.unprocessedChapterId).toBe(result.chapterId);
    expect(
      result.copy.book.remainingChapters[2].document.blocks[0].runs,
    ).toEqual([]);
    await expect(page.getByLabel("Current chapter")).toBeDisabled();
    await page.evaluate(
      (changeBookId) => window.proseRecovery.replace(changeBookId),
      changeBookId,
    );
    await page
      .getByRole("button", { name: "Retry editor", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "The editor could not be displayed" }),
    ).toBeVisible();
    await expect(page.getByLabel("Chapter text", { exact: true })).toBeHidden();
    await page
      .getByRole("button", { name: "Download recovery copy", exact: true })
      .click();
    const recovered = await page.evaluate(() =>
      JSON.parse(window.proseRecovery.downloaded),
    );
    expect(recovered.unprocessedText).toBe("Preserve my fourth chapter draft");
    expect(recovered.unprocessedChapterId).toBe(result.chapterId);
    expect(recovered.unprocessedBookId).toBe(result.bookId);
  });
