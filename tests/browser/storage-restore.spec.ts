import { test, expect } from "./fixtures";

test("reopening an interrupted staged restore keeps the original book and incoming candidate", async ({
  page,
}) => {
  await page.goto("/experiments.html");
  const result = await page.evaluate(async () => {
    const name = `restore-${crypto.randomUUID()}`;
    const repository = window.experiments.createRepository(name);
    const original = window.experiments.storageFixture();
    const head = await repository.create(original);
    const candidate = {
      ...original,
      bookId: "incoming",
      title: "Incoming book",
    };
    const staged = await repository.stageRestore(candidate, head);
    repository.close();
    const reopened = window.experiments.createRepository(name);
    const before = await reopened.read();
    const candidates = await reopened.recoveryCandidates();
    await reopened.activateRestore(staged);
    const after = await reopened.read();
    const retained = await reopened.readDataset(head.datasetId);
    await reopened.destroy();
    return {
      before: before.snapshot.title,
      candidate: candidates[0]?.snapshot.title,
      after: after.snapshot.title,
      retained: retained.snapshot.title,
    };
  });
  expect(result).toEqual({
    before: "Original book",
    candidate: "Incoming book",
    after: "Incoming book",
    retained: "Original book",
  });
});

for (const point of ["before-handoff", "after-handoff"] as const) {
  test(`failure ${point} leaves the original active and candidate recoverable`, async ({
    page,
  }) => {
    await page.goto("/experiments.html");
    const result = await page.evaluate(async (point) => {
      const name = `handoff-${crypto.randomUUID()}`;
      const initial = window.experiments.createRepository(name);
      const snapshot = window.experiments.storageFixture();
      const head = await initial.create(snapshot);
      const staged = await initial.stageRestore(
        { ...snapshot, title: "Incoming" },
        head,
      );
      initial.close();
      const failing = window.experiments.createRepository(name, {
        fault: (current) => {
          if (current === point) throw new Error("Interrupted handoff");
        },
      });
      let failure = "";
      try {
        await failing.activateRestore(staged);
      } catch (error) {
        failure = String(error);
      }
      failing.close();
      const reopened = window.experiments.createRepository(name);
      const active = await reopened.read();
      const candidates = await reopened.recoveryCandidates();
      await reopened.destroy();
      return {
        failure,
        title: active.snapshot.title,
        candidates: candidates.map((candidate) => candidate.snapshot.title),
      };
    }, point);
    expect(result.failure).toContain("Interrupted handoff");
    expect(result.title).toBe("Original book");
    expect(result.candidates).toEqual(["Incoming"]);
  });
}

test("edits committed during staging prevent an outdated restore from activating", async ({
  page,
}) => {
  await page.goto("/experiments.html");
  const result = await page.evaluate(async () => {
    const repository = window.experiments.createRepository(
      `stale-restore-${crypto.randomUUID()}`,
    );
    const snapshot = window.experiments.storageFixture();
    const head = await repository.create(snapshot);
    const staged = await repository.stageRestore(
      { ...snapshot, title: "Old incoming copy" },
      head,
    );
    await repository.save(head, { ...snapshot, title: "New writing" });
    let error = "";
    try {
      await repository.activateRestore(staged);
    } catch (failure) {
      error = String(failure);
    }
    const active = await repository.read();
    const candidates = await repository.recoveryCandidates();
    await repository.destroy();
    return {
      error,
      title: active.snapshot.title,
      candidates: candidates.length,
    };
  });
  expect(result.error).toContain("Revision conflict");
  expect(result.title).toBe("New writing");
  expect(result.candidates).toBe(1);
});

test("insufficient admitted capacity leaves the incoming snapshot and active book untouched", async ({
  page,
}) => {
  await page.goto("/experiments.html");
  const result = await page.evaluate(async () => {
    const name = `capacity-${crypto.randomUUID()}`;
    const initial = window.experiments.createRepository(name);
    const candidate = window.experiments.storageFixture();
    const head = await initial.create(candidate);
    initial.close();
    const limited = window.experiments.createRepository(name, {
      capacityBytes: 1,
    });
    let error = "";
    try {
      await limited.stageRestore(candidate, head);
    } catch (failure) {
      error = failure instanceof Error ? failure.name : String(failure);
    }
    const active = await limited.read();
    const candidates = await limited.recoveryCandidates();
    await limited.destroy();
    return {
      error,
      title: active.snapshot.title,
      candidates: candidates.length,
      incoming: await candidate.assets[0]?.bytes.text(),
    };
  });
  expect(result).toEqual({
    error: "QuotaExceededError",
    title: "Original book",
    candidates: 0,
    incoming: "original picture bytes",
  });
});
