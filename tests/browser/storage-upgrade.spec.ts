import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";

for (const failure of [
  "none",
  "after-safety",
  "after-stage",
  "before-switch",
  "after-switch",
] as const) {
  test(`explicit schema upgrade preserves original bytes and rolls back at ${failure}`, async ({
    page,
  }) => {
    await openBook(page);
    const result = await page.evaluate(async (failure) => {
      const databasePath = "/src/platform/browser/writing-database.ts";
      const backupPath = "/src/platform/browser/backup-repository.ts";
      const bookPath = "/src/features/book/index.ts";
      const recoveryPath = "/src/features/recovery/index.ts";
      const {
        WritingDatabase,
      }: typeof import("../../src/platform/browser/writing-database") =
        await import(databasePath);
      const {
        BrowserBackupRepository,
      }: typeof import("../../src/platform/browser/backup-repository") =
        await import(backupPath);
      const { createWritingBook }: typeof import("../../src/features/book") =
        await import(bookPath);
      const {
        upgradeStoredBook,
        storageUpgradeState,
      }: typeof import("../../src/features/recovery") = await import(
        recoveryPath
      );
      const name = `schema-upgrade-${crypto.randomUUID()}`;
      const db = new WritingDatabase(name);
      const original = {
        revision: 7,
        book: {
          ...createWritingBook("UTC", {
            id: () => crypto.randomUUID(),
            now: () => "2026-12-11T12:00:00.000Z",
          }),
          schemaVersion: 11,
        },
      };
      original.book.title = "Preserved older writing";
      await db.transaction("rw", db.tables, async () => {
        await db.books.put({ id: "original", payload: original });
        await db.heads.put({ id: "active", datasetId: "original" });
      });
      const repository = new BrowserBackupRepository(name, {
        fault(point) {
          if (point === failure)
            throw new DOMException("Upgrade interrupted", "QuotaExceededError");
        },
      });
      let failed = false;
      try {
        await upgradeStoredBook(original, repository);
      } catch {
        failed = true;
      }
      repository.close();
      db.close();
      const reopened = new WritingDatabase(name);
      const raw = await reopened.transaction("r", reopened.tables, () =>
        reopened.readActive(),
      );
      const points = await reopened.recovery.toArray();
      const summary = (await reopened.library.toArray())[0]?.summary;
      const pointCountBeforeInspection = await reopened.recovery.count();
      const rowsBeforeInspection = await reopened.books.count();
      const states = [storageUpgradeState(raw), storageUpgradeState(raw)];
      const noRepeatedWrites =
        rowsBeforeInspection === (await reopened.books.count()) &&
        pointCountBeforeInspection === (await reopened.recovery.count());
      if (failure === "none") {
        const second = new BrowserBackupRepository(name);
        const snapshot = await second.snapshot();
        if (!snapshot) throw new Error("Missing upgraded snapshot");
        await second.activate(await second.stage(snapshot));
        second.close();
      }
      const retainedSafety = points[0]
        ? await reopened.recovery.get(points[0].id)
        : undefined;
      const originalAfter = await reopened.books.get("original");
      const safety = points[0]?.payload;
      const candidates = await reopened.stages.count();
      await reopened.delete();
      return {
        failed,
        summary,
        raw,
        safety,
        originalPreserved:
          JSON.stringify(originalAfter?.payload) === JSON.stringify(original),
        candidates,
        states,
        noRepeatedWrites,
        retainedExactSafety:
          JSON.stringify(retainedSafety?.payload) ===
          JSON.stringify(points[0]?.payload),
      };
    }, failure);
    expect(result.failed).toBe(failure !== "none");
    if (failure === "none")
      expect(result.summary).toMatchObject({ revision: 8, editedAt: null });
    expect(result.originalPreserved).toBe(true);
    expect(result.safety).toMatchObject({
      reason: "pre-migration",
      saved: {
        revision: 7,
        book: { schemaVersion: 11, title: "Preserved older writing" },
      },
    });
    expect(result.raw).toMatchObject({
      revision: failure === "none" ? 8 : 7,
      book: { schemaVersion: failure === "none" ? 12 : 11 },
    });
    expect(result.candidates).toBe(
      ["before-switch", "after-switch"].includes(failure) ? 1 : 0,
    );
    expect(result.states).toEqual(
      failure === "none" ? ["current", "current"] : ["required", "required"],
    );
    expect(result.noRepeatedWrites).toBe(true);
    expect(result.retainedExactSafety).toBe(true);
  });
}

test("an older stored book opens read-only and upgrades only on an explicit action", async ({
  page,
}) => {
  await openBook(page);
  await page.evaluate(async () => {
    const databasePath = "/src/platform/browser/writing-database.ts";
    const bookPath = "/src/features/book/index.ts";
    const {
      WritingDatabase,
      WRITING_DATABASE_NAME,
    }: typeof import("../../src/platform/browser/writing-database") =
      await import(databasePath);
    const { createWritingBook }: typeof import("../../src/features/book") =
      await import(bookPath);
    const db = new WritingDatabase(WRITING_DATABASE_NAME);
    const book = {
      ...createWritingBook("UTC", {
        id: () => crypto.randomUUID(),
        now: () => "2026-12-11T12:00:00.000Z",
      }),
      schemaVersion: 11,
    };
    await db.transaction("rw", db.tables, async () => {
      await db.books.put({ id: "legacy", payload: { revision: 2, book } });
      await db.heads.put({ id: "active", datasetId: "legacy" });
    });
    db.close();
  });
  await openBook(page);
  await expect(
    page.getByRole("heading", { name: "Upgrade your stored book" }),
  ).toBeVisible();
  await expect(
    page.getByRole("textbox", { name: "Chapter text", exact: true }),
  ).toHaveCount(0);
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Upgrade saved book", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Upgrade saved book", exact: true })
    .click();
  await expect(
    page.getByRole("textbox", { name: "Chapter text", exact: true }),
  ).toBeEditable();
  await expect(page.locator("#restore-points")).toContainText(
    "Saved before a storage update",
  );
});
