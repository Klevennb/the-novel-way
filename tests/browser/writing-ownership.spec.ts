import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";

test("editing control and revision are checked atomically even without notifications", async ({
  page,
}) => {
  await openBook(page);
  const result = await page.evaluate(async () => {
    const repositoryPath = "/src/platform/browser/writing-repository.ts";
    const bookPath = "/src/features/book/index.ts";
    const {
      BrowserWritingRepository,
    }: typeof import("../../src/platform/browser/writing-repository") =
      await import(repositoryPath);
    const {
      createWritingBook,
      WritingSession,
    }: typeof import("../../src/features/book") = await import(bookPath);
    const name = `ownership-${crypto.randomUUID()}`;
    const owner = new BrowserWritingRepository(name);
    const reader = new BrowserWritingRepository(name);
    const ports = {
      id: () => crypto.randomUUID(),
      now: () => "2026-12-03T12:00:00.000Z",
    };
    const saved = await owner.create(createWritingBook("UTC", ports));
    const observed = await reader.inspect();
    const draft = new WritingSession(saved, owner, ports);
    draft.edit("Losing draft");
    const claim = await reader.claim({
      revision: saved.revision,
      control: observed.control,
    });
    await draft.flush();
    const stale = await owner
      .claim({ revision: saved.revision, control: observed.control })
      .then(
        () => false,
        () => true,
      );
    const current = await reader.load();
    await reader.release();
    const released = await owner.inspect();
    reader.close();
    await owner.destroy();
    return {
      loser: draft.state,
      recovery: draft.recoveryDownload(),
      stale,
      unchanged: JSON.stringify(current) === JSON.stringify(saved),
      claimed: claim.control.owner === reader.ownerId,
      released: released.control.owner,
    };
  });
  expect(result).toMatchObject({
    loser: { access: "read-only", status: "failed" },
    stale: true,
    unchanged: true,
    claimed: true,
    released: null,
  });
  expect(result.recovery).toContain("Losing draft");
});
