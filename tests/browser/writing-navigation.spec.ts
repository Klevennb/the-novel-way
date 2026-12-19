import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";

test("a cached-page resume event restores draft navigation protection", async ({
  page,
}) => {
  await openBook(page);
  await expect(page.getByRole("button", { name: "Create book" })).toBeVisible();
  await page.evaluate(async () => {
    const repoPath = "/src/platform/browser/writing-repository.ts";
    const bookPath = "/src/features/book/index.ts";
    const lifecyclePath = "/src/platform/browser/writing-lifecycle.ts";
    const {
      BrowserWritingRepository,
    }: typeof import("../../src/platform/browser/writing-repository") =
      await import(repoPath);
    const {
      EditingWorkspace,
      createWritingBook,
      mountWritingView,
    }: typeof import("../../src/features/book") = await import(bookPath);
    const {
      protectWritingLifecycle,
    }: typeof import("../../src/platform/browser/writing-lifecycle") =
      await import(lifecyclePath);
    const databaseName = `resume-${crypto.randomUUID()}`;
    const repository = new BrowserWritingRepository(databaseName);
    const picturesPath = "/src/platform/browser/picture-library.ts";
    const {
      BrowserPictureLibrary,
    }: typeof import("../../src/platform/browser/picture-library") =
      await import(picturesPath);
    const pictures = new BrowserPictureLibrary(databaseName);
    const ports = {
      id: () => crypto.randomUUID(),
      now: () => "2026-12-04T12:00:00.000Z",
    };
    await repository.create(createWritingBook("UTC", ports));
    const workspace = await EditingWorkspace.open(repository, ports);
    const root = document.querySelector<HTMLElement>("#app");
    if (!root) throw new Error("Missing root");
    // Keep the page alive at the navigation port, then deliver the persisted
    // pageshow event. This does not depend on test-browser BFCache eligibility.
    const view = mountWritingView(
      root,
      workspace,
      {
        download: () => {},
        navigate: () => {},
      },
      pictures,
    );
    protectWritingLifecycle(workspace, view);
    root
      .querySelector<HTMLAnchorElement>('nav a[href*="reader.html"]')
      ?.click();
    window.dispatchEvent(
      new PageTransitionEvent("pageshow", { persisted: true }),
    );
    workspace.session.edit("Recovered cached-page draft");
  });
  await page.getByRole("link", { name: "Read book" }).click();
  await expect(
    page.getByRole("dialog", { name: "Keep your writing before leaving" }),
  ).toBeVisible();
});

test("canceling browser navigation restores protection for later unsaved writing", async ({
  page,
}) => {
  await openBook(page);
  await page.getByRole("button", { name: "Create book" }).click();
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.evaluate(() =>
    window.addEventListener(
      "beforeunload",
      (event) => {
        event.preventDefault();
        event.returnValue = "";
      },
      { once: true },
    ),
  );
  const prompted = page.waitForEvent("dialog", { timeout: 10000 });
  const navigating = page.getByRole("link", { name: "Read book" }).click();
  await (await prompted).dismiss();
  await navigating;
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (
      ...args: Parameters<IDBObjectStore["put"]>
    ) {
      if (this.name === "books")
        throw new DOMException("Storage full", "QuotaExceededError");
      return original.apply(this, args);
    };
  });
  await page
    .getByRole("textbox", { name: "Chapter text", exact: true })
    .fill("Protected after canceling navigation");
  await expect(page.getByRole("status")).toHaveText("Save failed");
  await page.getByRole("link", { name: "Read book" }).click();
  await expect(
    page.getByRole("dialog", { name: "Keep your writing before leaving" }),
  ).toBeVisible();
});

test("save-and-continue navigation failures reach the recovery boundary", async ({
  page,
}) => {
  await openBook(page);
  await expect(page.getByRole("button", { name: "Create book" })).toBeVisible();
  await page.evaluate(async () => {
    const repoPath = "/src/platform/browser/writing-repository.ts";
    const bookPath = "/src/features/book/index.ts";
    const {
      BrowserWritingRepository,
    }: typeof import("../../src/platform/browser/writing-repository") =
      await import(repoPath);
    const {
      EditingWorkspace,
      createWritingBook,
      mountWritingView,
    }: typeof import("../../src/features/book") = await import(bookPath);
    const databaseName = `navigation-failure-${crypto.randomUUID()}`;
    const repository = new BrowserWritingRepository(databaseName);
    const picturesPath = "/src/platform/browser/picture-library.ts";
    const {
      BrowserPictureLibrary,
    }: typeof import("../../src/platform/browser/picture-library") =
      await import(picturesPath);
    const pictures = new BrowserPictureLibrary(databaseName);
    const ports = {
      id: () => crypto.randomUUID(),
      now: () => "2026-12-04T12:00:00.000Z",
    };
    await repository.create(createWritingBook("UTC", ports));
    const workspace = await EditingWorkspace.open(repository, ports);
    const root = document.querySelector<HTMLElement>("#app");
    if (!root) throw new Error("Missing app root");
    mountWritingView(
      root,
      workspace,
      {
        download: () => {},
        navigate: () => {
          throw new Error("Navigation unavailable");
        },
      },
      pictures,
    );
  });
  await page
    .getByRole("textbox", { name: "Chapter text", exact: true })
    .fill("Committed before navigation error");
  await page.evaluate(() =>
    document
      .querySelector<HTMLAnchorElement>('nav a[href*="reader.html"]')
      ?.click(),
  );
  await page.getByRole("button", { name: "Save and continue" }).click();
  await expect(
    page.getByRole("heading", { name: "The editor could not be displayed" }),
  ).toBeVisible();
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await expect(
    page.getByRole("button", { name: "Download recovery copy", exact: true }),
  ).toBeFocused();
});

test("browser unload warnings retain failed drafts when the author cancels leaving", async ({
  page,
}) => {
  await openBook(page);
  await page.getByRole("button", { name: "Create book" }).click();
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (
      ...args: Parameters<IDBObjectStore["put"]>
    ) {
      if (this.name === "books")
        throw new DOMException("Storage full", "QuotaExceededError");
      return original.apply(this, args);
    };
  });
  await page
    .getByRole("textbox", { name: "Chapter text", exact: true })
    .fill("Keep on canceled unload");
  await expect(page.getByRole("status")).toHaveText("Save failed");
  const prompted = page.waitForEvent("dialog", { timeout: 10000 });
  const reloading = page.evaluate(() => {
    location.reload();
  });
  const dialog = await prompted;
  expect(dialog.type()).toBe("beforeunload");
  await dialog.dismiss();
  await reloading;
  await expect(
    page.getByRole("textbox", { name: "Chapter text", exact: true }),
  ).toHaveText("Keep on canceled unload");
});

test("choosing stay cancels an earlier save-and-continue navigation request", async ({
  page,
}) => {
  await openBook(page);
  await page.getByRole("button", { name: "Create book" }).click();
  await page.evaluate(async () => {
    const path = "/src/platform/browser/writing-repository.ts";
    const {
      BrowserWritingRepository,
    }: typeof import("../../src/platform/browser/writing-repository") =
      await import(path);
    const original = BrowserWritingRepository.prototype.save;
    BrowserWritingRepository.prototype.save = async function (...args) {
      await new Promise<void>((resolve) =>
        window.addEventListener("release-save", () => resolve(), {
          once: true,
        }),
      );
      return original.apply(this, args);
    };
  });
  await page
    .getByRole("textbox", { name: "Chapter text", exact: true })
    .fill("Stay while saving");
  await expect(page.getByRole("status")).toHaveText("Saving…");
  // An earlier automatic shelf flush must not override the later Stay choice.
  await page.getByRole("link", { name: "Bookshelf" }).click();
  await page.getByRole("link", { name: "Read book" }).click();
  await page.getByRole("button", { name: "Save and continue" }).click();
  await page.getByRole("button", { name: "Stay here" }).click();
  await page.evaluate(() => window.dispatchEvent(new Event("release-save")));
  await expect(page.getByRole("status")).toHaveText("Saved");
  await expect(page).toHaveURL(/writing\.html\?entry=[^#]+$/);
});
