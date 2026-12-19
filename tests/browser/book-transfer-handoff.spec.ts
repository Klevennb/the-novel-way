import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";

type Scenario =
  | { target: "empty" | "book"; mode: "fail"; point: Point }
  | { target: "empty" | "book"; mode: "quota" }
  | { target: "empty"; mode: "created-elsewhere" | "interrupted" }
  | { target: "book"; mode: "edited" };
type Point = "after-safety" | "after-stage" | "before-switch" | "after-switch";

/**
 * Import a real transfer into an empty or existing database while a fault,
 * interruption or competing write lands. Nothing may change the stored book,
 * and a clean retry must then import the transfer exactly once, with its
 * history intact and no new activity.
 */
async function runImport(scenario: Scenario) {
  const load = async <T>(path: string): Promise<T> => import(path);
  const { BrowserWritingRepository } = await load<
    typeof import("../../src/platform/browser/writing-repository")
  >("/src/platform/browser/writing-repository.ts");
  const { BrowserBackupRepository } = await load<
    typeof import("../../src/platform/browser/backup-repository")
  >("/src/platform/browser/backup-repository.ts");
  const book = await load<typeof import("../../src/features/book")>(
    "/src/features/book/index.ts",
  );
  const recovery = await load<typeof import("../../src/features/recovery")>(
    "/src/features/recovery/index.ts",
  );
  const ports = {
    id: () => crypto.randomUUID(),
    now: () => "2026-12-09T12:00:00.000Z",
  };
  const written = async (name: string, text: string) => {
    const writer = new BrowserWritingRepository(name);
    const created = book.createWritingBook("UTC", ports);
    created.title = text;
    const session = new book.WritingSession(
      await writer.create(created),
      writer,
      ports,
    );
    session.edit(text);
    await session.flush();
    return { name, writer, session };
  };
  const source = await written(`source-${crypto.randomUUID()}`, "Transferred");
  const sourceSnapshot = await new BrowserBackupRepository(
    source.name,
  ).snapshot();
  if (!sourceSnapshot) throw new Error("No source book");
  const transfer = recovery.decodeTransfer(
    recovery.encodeTransfer(
      recovery.createTransfer(sourceSnapshot, ports.now()),
    ),
  );

  const name = `target-${crypto.randomUUID()}`;
  const target =
    scenario.target === "book" ? await written(name, "Current") : undefined;
  const reader = new BrowserBackupRepository(name);
  const verify = async () => {
    const current = await reader.snapshot();
    if (!current) return null;
    const check = recovery.verifyReplacementBackup(
      current,
      await recovery.decodeBackup(await recovery.encodeBackup(current)),
    );
    if (check.kind !== "verified") throw new Error(check.reason);
    return check;
  };
  const verified = await verify();
  const faulty = new BrowserBackupRepository(name, {
    fault: (point) => {
      if (scenario.mode === "fail" && point === scenario.point)
        throw new Error(`Injected at ${point}`);
      if (scenario.mode === "quota" && point === "after-stage")
        throw new DOMException("Storage is full", "QuotaExceededError");
    },
  });
  let failure = "";
  try {
    if (scenario.mode === "created-elsewhere")
      await new BrowserWritingRepository(name).create(
        book.createWritingBook("UTC", ports),
      );
    if (scenario.mode === "edited" && target) {
      target.session.edit("Current, edited after the check");
      await target.session.flush();
    }
    if (scenario.mode === "interrupted") {
      // The page closes after staging, before activation.
      await faulty.stage(
        { active: transfer.active, recovery: transfer.recovery },
        { expected: null },
      );
      throw new Error("Interrupted");
    }
    await recovery.importTransfer(faulty, transfer, verified);
  } catch (error) {
    failure = error instanceof Error ? `${error.name}: ${error.message}` : "?";
  }
  const after = await new BrowserWritingRepository(name).load();
  const afterFailure =
    after === null ? null : book.savedWritingBookSchema.parse(after);
  const candidates = (await reader.candidates()).length;

  let retried: unknown = null;
  if (scenario.mode !== "created-elsewhere") {
    await recovery.importTransfer(reader, transfer, await verify());
    retried = book.savedWritingBookSchema.parse(
      await new BrowserWritingRepository(name).load(),
    );
  }
  return {
    failure,
    afterFailure: afterFailure && {
      title: afterFailure.book.title,
      text: book.chapterText(afterFailure.book),
    },
    candidates,
    transferred: transfer.active.book,
    retried,
  };
}

const scenarios: Scenario[] = [
  { target: "empty", mode: "fail", point: "after-stage" },
  { target: "empty", mode: "fail", point: "before-switch" },
  { target: "empty", mode: "fail", point: "after-switch" },
  { target: "empty", mode: "quota" },
  { target: "empty", mode: "interrupted" },
  { target: "empty", mode: "created-elsewhere" },
  { target: "book", mode: "fail", point: "after-safety" },
  { target: "book", mode: "fail", point: "before-switch" },
  { target: "book", mode: "quota" },
  { target: "book", mode: "edited" },
];

for (const scenario of scenarios)
  test(`a ${JSON.stringify(scenario)} import keeps the stored book and retries cleanly`, async ({
    page,
  }) => {
    await openBook(page);
    const result = await page.evaluate(runImport, scenario);
    expect(result.failure).not.toBe("");
    if (scenario.mode === "quota")
      expect(result.failure).toContain("QuotaExceededError");
    if (scenario.mode === "created-elsewhere") {
      expect(result.failure).toContain("ExistingBookError");
      expect(result.afterFailure?.title).toBe("My book");
      return;
    }
    if (scenario.mode === "edited")
      expect(result.failure).toContain("OutdatedBackupError");
    expect(result.afterFailure).toEqual(
      scenario.target === "empty"
        ? null
        : {
            title: "Current",
            text:
              scenario.mode === "edited"
                ? "Current, edited after the check"
                : "Current",
          },
    );
    // A committed stage stays reviewable when activation never completes;
    // faults during staging roll it back.
    const staged =
      scenario.mode === "interrupted" ||
      (scenario.mode === "fail" &&
        (scenario.point === "before-switch" ||
          scenario.point === "after-switch"));
    expect(result.candidates).toBe(staged ? 1 : 0);
    expect(result.retried).toMatchObject({
      book: {
        id: result.transferred.id,
        title: "Transferred",
        activity: result.transferred.activity,
      },
    });
  });
