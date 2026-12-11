import { test, expect } from "./fixtures";

for (const interrupted of [false, true]) {
  test(`an untouched legacy book supports ${interrupted ? "resuming an older staged restore" : "a new restore before any writing save"}`, async ({
    page,
  }) => {
    await page.goto("/writing.html");
    const result = await page.evaluate(async (interrupted) => {
      const databasePath = "/src/platform/browser/writing-database.ts";
      const backupPath = "/src/platform/browser/backup-repository.ts";
      const bookPath = "/src/features/book/index.ts";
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
      const ports = {
        id: () => crypto.randomUUID(),
        now: () => "2026-12-04T12:00:00.000Z",
      };
      const name = `legacy-restore-${crypto.randomUUID()}`;
      const original = {
        revision: 5,
        book: { ...createWritingBook("UTC", ports), schemaVersion: 1 },
      };
      for (const key of [
        "notes",
        "author",
        "remainingChapters",
        "groups",
        "goal",
        "trash",
        "writingPreferences",
        "ideaBoard",
        "mindMaps",
      ])
        Reflect.deleteProperty(original.book, key);
      original.book.title = "Original legacy book";
      const incoming = { revision: 0, book: createWritingBook("UTC", ports) };
      incoming.book.title = "Incoming book";
      incoming.book.notes = [
        {
          id: ports.id(),
          chapterId: incoming.book.chapter?.id,
          title: "",
          body: "Incoming private text",
          anchor: { kind: "chapter" },
        },
      ];
      const snapshot = { active: incoming, recovery: [] };
      const control = { owner: null, generation: 0 };
      const db = new WritingDatabase(name);
      await db.transaction("rw", db.tables, async () => {
        await db.books.add({ id: "active", payload: original });
        await db.heads.add({ id: "active", datasetId: "active" });
        if (interrupted) {
          const oldIncoming = {
            ...incoming,
            book: { ...incoming.book, schemaVersion: 1 },
          };
          for (const key of [
            "notes",
            "author",
            "remainingChapters",
            "groups",
            "goal",
            "trash",
            "writingPreferences",
            "ideaBoard",
            "mindMaps",
          ])
            Reflect.deleteProperty(oldIncoming.book, key);
          await db.recovery.add({
            id: "00000000-0000-4000-8000-000000000001",
            payload: {
              id: "00000000-0000-4000-8000-000000000001",
              createdAt: ports.now(),
              saved: original,
            },
          });
          await db.stages.add({
            id: "00000000-0000-4000-8000-000000000002",
            payload: {
              snapshot: { active: oldIncoming, recovery: [] },
              baseline: original,
              control,
              createdAt: ports.now(),
            },
          });
        }
      });
      db.close();
      const repository = new BrowserBackupRepository(name);
      const stage = interrupted
        ? "00000000-0000-4000-8000-000000000002"
        : await repository.stage(snapshot);
      await repository.activate(stage);
      const restored = await repository.snapshot();
      repository.close();
      const cleanup = new WritingDatabase(name);
      await cleanup.delete();
      return restored;
    }, interrupted);
    expect(result?.active).toMatchObject({
      revision: 6,
      book: { schemaVersion: 11, title: "Incoming book", activity: [] },
    });
    expect(result?.active.book.notes.map((note) => note.body)).toEqual(
      interrupted ? [] : ["Incoming private text"],
    );
    expect(
      result?.recovery.some(
        (record) => record.saved.book.title === "Original legacy book",
      ),
    ).toBe(true);
  });
}
