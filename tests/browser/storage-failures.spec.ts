import { test, expect } from "./fixtures";

for (const operation of ["save", "stageRestore"] as const) {
  test(`a quota failure after writing notes aborts the entire ${operation}`, async ({
    page,
  }) => {
    await page.goto("/experiments.html");
    const result = await page.evaluate(async (operation) => {
      const name = `rollback-${crypto.randomUUID()}`;
      const original = window.experiments.createRepository(name);
      const snapshot = window.experiments.storageFixture();
      const head = await original.create(snapshot);
      original.close();
      const failing = window.experiments.createRepository(name, {
        fault: (point) => {
          if (point === "after-notes")
            throw new DOMException(
              "Injected quota failure",
              "QuotaExceededError",
            );
        },
      });
      let error = "";
      try {
        const incoming = {
          ...snapshot,
          title: "Must not persist",
          notes: [],
          activity: [
            { id: "failure", delta: 99, occurredAt: "2026-12-01T10:00:00Z" },
          ],
        };
        if (operation === "save") await failing.save(head, incoming);
        else await failing.stageRestore(incoming, head);
      } catch (failure) {
        error = failure instanceof Error ? failure.name : String(failure);
      }
      failing.close();
      const reopened = window.experiments.createRepository(name);
      const saved = await reopened.read();
      const asset = await saved.snapshot.assets[0]?.bytes.text();
      const candidates = await reopened.recoveryCandidates();
      await reopened.destroy();
      return {
        error,
        revision: saved.revision,
        title: saved.snapshot.title,
        notes: saved.snapshot.notes.length,
        activity: saved.snapshot.activity,
        asset,
        candidates: candidates.length,
      };
    }, operation);
    expect(result).toEqual({
      error: "QuotaExceededError",
      revision: 0,
      title: "Original book",
      notes: 3,
      activity: [],
      asset: "original picture bytes",
      candidates: 0,
    });
  });
}
