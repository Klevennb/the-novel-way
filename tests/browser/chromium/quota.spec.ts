import { test, expect } from "../fixtures";

test("Chromium-enforced origin quota aborts a real asset write without replacing the book", async ({
  page,
  context,
}) => {
  await page.goto("/experiments.html");
  const name = `native-quota-${Date.now()}`;
  const client = await context.newCDPSession(page);
  await client.send("Storage.overrideQuotaForOrigin", {
    origin: "http://127.0.0.1:4173",
    quotaSize: 1024 * 1024,
  });
  const quota = await client.send("Storage.getUsageAndQuota", {
    origin: "http://127.0.0.1:4173",
  });
  expect(quota.overrideActive).toBe(true);
  expect(quota.quota).toBe(1024 * 1024);
  const head = await page.evaluate(async (name) => {
    const repository = window.experiments.createRepository(name);
    try {
      return await repository.create(window.experiments.storageFixture());
    } finally {
      repository.close();
    }
  }, name);
  try {
    const result = await page.evaluate(
      async ({ name, head }) => {
        const repository = window.experiments.createRepository(name);
        const snapshot = window.experiments.storageFixture();
        let error = "";
        try {
          await repository.save(head, {
            ...snapshot,
            title: "Should roll back",
            assets: [
              {
                id: "harbour",
                bytes: new Blob([new Uint8Array(4 * 1024 * 1024)]),
              },
            ],
          });
        } catch (failure) {
          error = failure instanceof Error ? failure.name : String(failure);
        }
        const saved = await repository.read();
        await repository.destroy();
        return { error, title: saved.snapshot.title, revision: saved.revision };
      },
      { name, head },
    );
    // Chromium may surface an aborted quota-limited transaction as AbortError.
    expect(["QuotaExceededError", "AbortError"]).toContain(result.error);
    expect(result.title).toBe("Original book");
    expect(result.revision).toBe(0);
  } finally {
    await client.send("Storage.overrideQuotaForOrigin", {
      origin: "http://127.0.0.1:4173",
    });
    await client.detach();
  }
});
