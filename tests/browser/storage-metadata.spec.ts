import { test, expect } from "./fixtures";

for (const scenario of [
  {
    name: "infinite revision",
    revision: Infinity,
    status: "active",
    readable: false,
  },
  {
    name: "exhausted revision",
    revision: Number.MAX_SAFE_INTEGER,
    status: "active",
    readable: true,
  },
  { name: "inactive target", revision: 0, status: "retained", readable: false },
]) {
  test(`${scenario.name} cannot permit an unsafe save`, async ({ page }) => {
    await page.goto("/experiments.html");
    const result = await page.evaluate(async (scenario) => {
      const name = `metadata-${crypto.randomUUID()}`;
      const original = window.experiments.createRepository(name);
      const snapshot = window.experiments.storageFixture();
      const head = await original.create(snapshot);
      original.close();
      // Simulate malformed persisted input from an external writer, then use
      // only repository reads/saves to verify the public boundary's behavior.
      async function overwriteMetadata(revision: number, status: string) {
        const database = await new Promise<IDBDatabase>((resolve, reject) => {
          const request = indexedDB.open(name);
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
        try {
          await new Promise<void>((resolve, reject) => {
            const transaction = database.transaction("datasets", "readwrite");
            transaction.objectStore("datasets").put({
              id: head.datasetId,
              bookId: snapshot.bookId,
              title: snapshot.title,
              revision,
              status,
            });
            transaction.oncomplete = () => resolve();
            transaction.onabort = () => reject(transaction.error);
          });
        } finally {
          database.close();
        }
      }
      await overwriteMetadata(scenario.revision, scenario.status);
      const repository = window.experiments.createRepository(name);
      let readable = false;
      try {
        await repository.read();
        readable = true;
      } catch {
        /* Expected boundary rejection. */
      }
      let error = "";
      try {
        await repository.save(
          { ...head, revision: scenario.revision },
          { ...snapshot, title: "Unsafe overwrite" },
        );
      } catch (failure) {
        error = String(failure);
      }
      repository.close();
      await overwriteMetadata(0, "active");
      const reopened = window.experiments.createRepository(name);
      const saved = await reopened.read();
      await reopened.destroy();
      return { readable, error, title: saved.snapshot.title };
    }, scenario);
    expect(result.readable).toBe(scenario.readable);
    expect(result.error.length).toBeGreaterThan(0);
    expect(result.title).toBe("Original book");
  });
}
