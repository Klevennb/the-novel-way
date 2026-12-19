import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";
import { LEGACY_IDS, installLibraryHelpers } from "./library-fixtures";

test.beforeEach(async ({ page }) => {
  await installLibraryHelpers(page);
  await openBook(page);
});

test("migrates a database 6 book into one library entry without rewriting data", async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const name = `library-migration-${crypto.randomUUID()}`;
    const { current } = await window.libraryTest.seedLegacyLayout(name);
    const before = await window.libraryTest.dump(name);
    const {
      BrowserBookLibrary,
    }: typeof import("../../src/platform/browser/book-library") = await import(
      window.libraryTest.paths.library
    );
    const library = new BrowserBookLibrary(name);
    const listing = await library.entries();
    library.close();
    const after = await window.libraryTest.dump(name);
    const reopened = new BrowserBookLibrary(name);
    const again = await reopened.entries();
    const entryId = listing.entries[0]?.id ?? "";
    const lookups = [
      await reopened.find(entryId),
      await reopened.find("nonexistent"),
    ];
    reopened.close();
    const preserved = Object.fromEntries(
      Object.entries(before.stores).map(([store, rows]) => [
        store,
        JSON.stringify(after.stores[store]) === JSON.stringify(rows),
      ]),
    );
    return {
      currentBookId: current.book.id,
      versions: [before.version, after.version],
      preserved,
      listing,
      againIds: again.entries.map((entry) => entry.id),
      lookups: lookups.map((lookup) => lookup.kind),
      associations: Object.fromEntries(
        (after.stores.associations ?? []).map((row) => [
          row.id,
          (row.payload as { owner: unknown }).owner,
        ]),
      ),
    };
  });
  expect(result.versions).toEqual([60, 70]);
  expect(Object.values(result.preserved).every(Boolean)).toBe(true);
  expect(Object.keys(result.preserved).sort()).toEqual(
    [
      "assets",
      "books",
      "control",
      "heads",
      "print",
      "reading",
      "recovery",
      "stages",
    ].sort(),
  );
  expect(result.listing.unreadable).toEqual([]);
  expect(result.listing.entries).toEqual([
    expect.objectContaining({
      storageKey: "active",
      bookId: result.currentBookId,
      origin: "migrated",
    }),
  ]);
  const entryId = result.listing.entries[0]?.id;
  expect(entryId).not.toBe(result.currentBookId);
  expect(result.againIds).toEqual([entryId]);
  expect(result.lookups).toEqual(["available", "missing"]);
  const own = { kind: "entry", entryId };
  const otherBook = { kind: "legacy", reason: "other-book" };
  expect(result.associations).toEqual({
    "books:active": own,
    "books:earlier": otherBook,
    [`recovery:${LEGACY_IDS.pointCurrent}`]: own,
    [`recovery:${LEGACY_IDS.safetyReplaced}`]: otherBook,
    [`recovery:${LEGACY_IDS.mystery}`]: {
      kind: "legacy",
      reason: "unreadable",
    },
    [`stages:${LEGACY_IDS.stageCurrent}`]: own,
  });
});

test("the migrated book still opens, is claimed and saves through the existing repository", async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const name = `library-save-${crypto.randomUUID()}`;
    const { current } = await window.libraryTest.seedLegacyLayout(name);
    const seeded = new Set(
      (await window.libraryTest.dump(name)).stores.recovery?.map(
        (row) => row.id,
      ),
    );
    const {
      BrowserWritingRepository,
    }: typeof import("../../src/platform/browser/writing-repository") =
      await import(window.libraryTest.paths.writing);
    const {
      WritingSession,
      chapterText,
    }: typeof import("../../src/features/book") = await import(
      window.libraryTest.paths.book
    );
    const repository = new BrowserWritingRepository(name);
    const observed = await repository.inspect();
    const loadedUnchanged =
      JSON.stringify(observed.raw) === JSON.stringify(current);
    await repository.claim({ revision: 4, control: observed.control });
    const session = new WritingSession(current, repository, {
      id: () => crypto.randomUUID(),
      now: () => "2026-12-12T12:00:00.000Z",
    });
    session.edit("Written after the library migration");
    await session.flush();
    repository.close();
    const {
      BrowserRestorePoints,
    }: typeof import("../../src/platform/browser/restore-point-store") =
      await import(window.libraryTest.paths.points);
    const points = new BrowserRestorePoints(name);
    const checkpoint = await points.checkpoint("2026-12-12T13:00:00.000Z");
    points.close();
    const reopened = new BrowserWritingRepository(name);
    const reloaded = (await reopened.load()) as typeof current;
    reopened.close();
    const dump = await window.libraryTest.dump(name);
    return {
      loadedUnchanged,
      control: observed.control,
      status: session.state.status,
      revision: reloaded.revision,
      text: chapterText(reloaded.book),
      entries: dump.stores.library?.length,
      heads: dump.stores.heads,
      checkpoint,
      checkpointOwners: (dump.stores.associations ?? [])
        .filter(
          (row) =>
            row.id.startsWith("recovery:") &&
            !seeded.has(row.id.slice("recovery:".length)),
        )
        .map((row) => (row.payload as { owner: { kind: string } }).owner.kind),
    };
  });
  expect(result).toEqual({
    loadedUnchanged: true,
    control: { owner: null, generation: 3 },
    status: "saved",
    revision: 5,
    text: "Written after the library migration",
    entries: 1,
    heads: [{ id: "active", datasetId: "active" }],
    checkpoint: "created",
    checkpointOwners: ["entry"],
  });
});

test("an interrupted migration leaves database 6 intact and retries whole", async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const name = `library-interrupted-${crypto.randomUUID()}`;
    await window.libraryTest.seedLegacyLayout(name);
    const before = await window.libraryTest.dump(name);
    const {
      BrowserBookLibrary,
    }: typeof import("../../src/platform/browser/book-library") = await import(
      window.libraryTest.paths.library
    );
    const failing = new BrowserBookLibrary(name, {
      migrationFault() {
        throw new Error("Interrupted during migration");
      },
    });
    const failure = await failing.entries().then(
      () => "",
      (error: unknown) => String(error),
    );
    failing.close();
    const interrupted = await window.libraryTest.dump(name);
    const retry = new BrowserBookLibrary(name);
    const listing = await retry.entries();
    retry.close();
    return {
      failure,
      interruptedVersion: interrupted.version,
      unchanged:
        JSON.stringify(interrupted.stores) === JSON.stringify(before.stores),
      entries: listing.entries.length,
    };
  });
  expect(result.failure).toContain("Interrupted during migration");
  expect(result.interruptedVersion).toBe(60);
  expect(result.unchanged).toBe(true);
  expect(result.entries).toBe(1);
});

test("a quota failure during the migration preserves database 6 for a later retry", async ({
  page,
}) => {
  // Native quota limits do not reliably stop these small writes, so the
  // browser's quota error is raised inside the real upgrade transaction.
  const result = await page.evaluate(async () => {
    const name = `library-quota-${crypto.randomUUID()}`;
    await window.libraryTest.seedLegacyLayout(name);
    const before = await window.libraryTest.dump(name);
    const {
      BrowserBookLibrary,
    }: typeof import("../../src/platform/browser/book-library") = await import(
      window.libraryTest.paths.library
    );
    const full = new BrowserBookLibrary(name, {
      migrationFault() {
        throw new DOMException("Storage is full", "QuotaExceededError");
      },
    });
    const failure = await full.entries().then(
      () => "",
      (error: unknown) => String(error),
    );
    full.close();
    const after = await window.libraryTest.dump(name);
    const retry = new BrowserBookLibrary(name);
    const entries = (await retry.entries()).entries.length;
    retry.close();
    return {
      failure,
      version: after.version,
      unchanged: JSON.stringify(after.stores) === JSON.stringify(before.stores),
      entries,
    };
  });
  expect(result.failure).toContain("Storage is full");
  expect(result).toMatchObject({ version: 60, unchanged: true, entries: 1 });
});

test("an empty installation registers its first book on creation, atomically", async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const name = `library-empty-${crypto.randomUUID()}`;
    const {
      BrowserBookLibrary,
    }: typeof import("../../src/platform/browser/book-library") = await import(
      window.libraryTest.paths.library
    );
    const {
      BrowserWritingRepository,
    }: typeof import("../../src/platform/browser/writing-repository") =
      await import(window.libraryTest.paths.writing);
    const { createWritingBook }: typeof import("../../src/features/book") =
      await import(window.libraryTest.paths.book);
    const library = new BrowserBookLibrary(name);
    const empty = await library.entries();
    const ports = {
      id: () => crypto.randomUUID(),
      now: () => "2026-12-12T12:00:00.000Z",
    };
    const repository = new BrowserWritingRepository(name);
    const book = createWritingBook("UTC", ports);
    const results = await Promise.allSettled([
      repository.create(book),
      new BrowserWritingRepository(name).create(
        createWritingBook("UTC", ports),
      ),
    ]);
    const created = await library.entries();
    library.close();
    repository.close();
    const dump = await window.libraryTest.dump(name);
    return {
      empty,
      created: results.filter((item) => item.status === "fulfilled").length,
      entries: created.entries,
      bookIds: (dump.stores.books ?? []).map(
        (row) => (row.payload as { book: { id: string } }).book.id,
      ),
      associations: dump.stores.associations?.map((row) => row.id),
    };
  });
  expect(result.empty).toEqual({ entries: [], unreadable: [] });
  expect(result.created).toBe(1);
  expect(result.entries).toEqual([
    expect.objectContaining({
      storageKey: "active",
      origin: "created",
      bookId: result.bookIds[0],
    }),
  ]);
  expect(result.bookIds).toHaveLength(1);
  expect(result.associations).toEqual(["books:active"]);
});

test("retained records without a current book stay legacy until a restore registers one", async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const name = `library-headless-${crypto.randomUUID()}`;
    const { createWritingBook }: typeof import("../../src/features/book") =
      await import(window.libraryTest.paths.book);
    const saved = {
      revision: 1,
      book: createWritingBook("UTC", {
        id: () => crypto.randomUUID(),
        now: () => "2026-12-01T12:00:00.000Z",
      }),
    };
    const createdAt = "2026-12-02T12:00:00.000Z";
    await window.libraryTest.seedVersion6(name, {
      recovery: [{ id: "kept", payload: { id: "kept", createdAt, saved } }],
      stages: [
        {
          id: "interrupted",
          payload: {
            snapshot: { active: saved, recovery: [] },
            baseline: null,
            control: { owner: null, generation: 0 },
            createdAt,
          },
        },
      ],
    });
    const {
      BrowserBookLibrary,
    }: typeof import("../../src/platform/browser/book-library") = await import(
      window.libraryTest.paths.library
    );
    const {
      BrowserBackupRepository,
    }: typeof import("../../src/platform/browser/backup-repository") =
      await import(window.libraryTest.paths.backup);
    const library = new BrowserBookLibrary(name);
    const before = await library.entries();
    const owners = async () =>
      Object.fromEntries(
        ((await window.libraryTest.dump(name)).stores.associations ?? []).map(
          (row) => [row.id, (row.payload as { owner: unknown }).owner],
        ),
      );
    const legacy = await owners();
    const backups = new BrowserBackupRepository(name);
    await backups.activate("interrupted");
    backups.close();
    const after = await library.entries();
    library.close();
    return { before, legacy, after, restored: await owners(), saved };
  });
  expect(result.before.entries).toEqual([]);
  expect(result.legacy).toEqual({
    "recovery:kept": { kind: "legacy", reason: "no-current-book" },
    "stages:interrupted": { kind: "legacy", reason: "no-current-book" },
  });
  expect(result.after.entries).toEqual([
    expect.objectContaining({
      origin: "restored",
      bookId: result.saved.book.id,
    }),
  ]);
  const own = { kind: "entry", entryId: result.after.entries[0]?.id };
  expect(result.restored).toEqual({
    "recovery:kept": own,
    "books:interrupted": own,
  });
});

test("replacing the current book keeps one entry and moves the old book's history to legacy", async ({
  page,
}) => {
  const result = await page.evaluate(async (ids) => {
    const name = `library-replace-${crypto.randomUUID()}`;
    // Staging refuses unreadable history, so this layout omits it.
    const { current } = await window.libraryTest.seedLegacyLayout(name, {
      unknownRecord: false,
    });
    const { createWritingBook }: typeof import("../../src/features/book") =
      await import(window.libraryTest.paths.book);
    const {
      BrowserBackupRepository,
    }: typeof import("../../src/platform/browser/backup-repository") =
      await import(window.libraryTest.paths.backup);
    const {
      BrowserRestorePoints,
    }: typeof import("../../src/platform/browser/restore-point-store") =
      await import(window.libraryTest.paths.points);
    const points = new BrowserRestorePoints(name);
    const owners = async () =>
      Object.fromEntries(
        ((await window.libraryTest.dump(name)).stores.associations ?? []).map(
          (row) => [row.id, (row.payload as { owner: unknown }).owner],
        ),
      );
    const pinnedId = await points.pin(
      current,
      "pre-restore",
      "2026-12-12T12:00:00.000Z",
    );
    const afterPin = await owners();
    await points.remove(pinnedId);
    const afterRemoval = await owners();
    const incoming = {
      revision: 0,
      book: createWritingBook("UTC", {
        id: () => crypto.randomUUID(),
        now: () => "2026-12-12T12:00:00.000Z",
      }),
    };
    const backups = new BrowserBackupRepository(name);
    const stageId = await backups.stage(
      { active: incoming, recovery: [] },
      { reason: "pre-replacement" },
    );
    const staged = await owners();
    await backups.activate(stageId);
    backups.close();
    points.close();
    const dump = await window.libraryTest.dump(name);
    return {
      pinnedId,
      afterPin,
      afterRemoval,
      stageId,
      staged,
      replaced: await owners(),
      entries: dump.stores.library?.map((row) => row.payload),
      currentId: current.book.id,
      incomingId: incoming.book.id,
      safetyIds: (dump.stores.recovery ?? [])
        .filter(
          (row) =>
            (row.payload as { reason?: string }).reason === "pre-replacement" &&
            row.id !== ids.safetyReplaced,
        )
        .map((row) => row.id),
    };
  }, LEGACY_IDS);
  expect(result.entries).toHaveLength(1);
  const entryId = (result.entries?.[0] as { id: string }).id;
  const own = { kind: "entry", entryId };
  const otherBook = { kind: "legacy", reason: "other-book" };
  expect(result.afterPin[`recovery:${result.pinnedId}`]).toEqual(own);
  expect(result.afterRemoval[`recovery:${result.pinnedId}`]).toBeUndefined();
  // A new stage belongs to its selected destination, not the incoming book.
  expect(result.staged[`stages:${result.stageId}`]).toEqual(own);
  expect(result.entries?.[0]).toMatchObject({
    storageKey: "active",
    bookId: result.incomingId,
    origin: "migrated",
  });
  expect(result.safetyIds).toHaveLength(1);
  expect(result.replaced).toMatchObject({
    "books:active": otherBook,
    [`recovery:${LEGACY_IDS.pointCurrent}`]: otherBook,
    [`recovery:${result.safetyIds[0]}`]: otherBook,
    [`books:${result.stageId}`]: own,
  });
  expect(result.replaced[`stages:${result.stageId}`]).toBeUndefined();
});

test("an older tab's database 6 connection is fenced by the upgrade", async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const name = `library-fence-${crypto.randomUUID()}`;
    await window.libraryTest.seedLegacyLayout(name);
    const old = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(name, 60);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    let notified = false;
    // As Dexie does in the previous build, yield to the version change.
    old.onversionchange = () => {
      notified = true;
      old.close();
    };
    const {
      BrowserBookLibrary,
    }: typeof import("../../src/platform/browser/book-library") = await import(
      window.libraryTest.paths.library
    );
    const library = new BrowserBookLibrary(name);
    const entries = (await library.entries()).entries.length;
    const reopenError = await new Promise<string>((resolve) => {
      const request = indexedDB.open(name, 60);
      request.onsuccess = () => {
        request.result.close();
        resolve("opened");
      };
      request.onerror = () => resolve(request.error?.name ?? "error");
    });
    library.close();
    return { notified, entries, reopenError };
  });
  expect(result).toEqual({
    notified: true,
    entries: 1,
    reopenError: "VersionError",
  });
});
