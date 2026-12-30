import { describe, expect, test } from "vitest";
import {
  createWritingBook,
  type SavedWritingBook,
} from "../../src/features/book";
import {
  CheckpointScheduler,
  backupReminder,
  reminderNotice,
  reminderText,
  storagePressure,
  unreachablePictures,
  cleanupTotal,
  type CheckpointResult,
  type CheckpointState,
} from "../../src/features/recovery";

const CREATED = "2026-12-01T09:00:00.000Z";
const HOUR = 60 * 60 * 1000;
const after = (hours: number) =>
  new Date(Date.parse(CREATED) + hours * HOUR).toISOString();

function saved(revision: number, id = "book-a"): SavedWritingBook {
  const book = createWritingBook("UTC", {
    id: () => `${id}-chapter`,
    now: () => CREATED,
  });
  return { revision, book: { ...book, id } };
}

describe("backup reminders", () => {
  test("a new, unchanged book needs no reminder", () => {
    expect(backupReminder(saved(0), null, after(72))).toEqual({ kind: "none" });
  });

  test("changes since the last request are reminded about after a day", () => {
    const request = { bookId: "book-a", revision: 3, requestedAt: after(1) };
    expect(backupReminder(saved(3), request, after(100))).toEqual({
      kind: "none",
    });
    expect(backupReminder(saved(4), request, after(24))).toEqual({
      kind: "none",
    });
    const due = backupReminder(saved(4), request, after(25));
    expect(due).toEqual({ kind: "due", lastRequestedAt: after(1) });
    expect(reminderText(due)).toMatch(
      /since your last backup download request on 2026-12-01/,
    );
    expect(reminderText(due)).toMatch(/Restore points stay in this browser/);
  });

  test("a request for another book counts as no request", () => {
    const request = { bookId: "book-old", revision: 50, requestedAt: after(1) };
    expect(backupReminder(saved(2), request, after(23))).toEqual({
      kind: "none",
    });
    const due = backupReminder(saved(2), request, after(24));
    expect(due).toEqual({ kind: "due", lastRequestedAt: null });
    expect(reminderText(due)).toMatch(
      /no full backup download has been requested/,
    );
    expect(reminderText({ kind: "none" })).toBe("");
  });

  test("the short notice follows the same reminder", () => {
    expect(reminderNotice({ kind: "none" })).toBe("");
    expect(reminderNotice({ kind: "due", lastRequestedAt: after(1) })).toMatch(
      /^Backup due \(last \d{4}-\d{2}-\d{2}\)\.$/,
    );
    expect(reminderNotice({ kind: "due", lastRequestedAt: null })).toBe(
      "Backup due.",
    );
  });
});

describe("storage cleanup", () => {
  const now = "2026-12-10T12:00:00.000Z";
  const stored = [
    { id: "used", addedAt: "2026-11-01T00:00:00.000Z", bytes: 10 },
    { id: "orphan", addedAt: "2026-11-01T00:00:00.000Z", bytes: 20 },
    { id: "fresh", addedAt: "2026-12-10T00:00:00.000Z", bytes: 40 },
    { id: "day-old", addedAt: "2026-12-09T12:00:00.000Z", bytes: 80 },
  ];

  test("only unreferenced pictures past their grace period are reclaimable", () => {
    const unreachable = unreachablePictures(stored, new Set(["used"]), now);
    expect(unreachable.map((picture) => picture.id)).toEqual([
      "orphan",
      "day-old",
    ]);
    expect(cleanupTotal(unreachable)).toEqual({ count: 2, bytes: 100 });
  });

  test("pressure is high from 80% of the quota and unknown without an estimate", () => {
    expect(storagePressure(null)).toBe("unknown");
    expect(storagePressure({ usage: 1, quota: 0 })).toBe("unknown");
    expect(storagePressure({ usage: 79, quota: 100 })).toBe("normal");
    expect(storagePressure({ usage: 80, quota: 100 })).toBe("high");
  });
});

describe("checkpoint scheduling", () => {
  function scheduler(results: (() => Promise<CheckpointResult>)[]) {
    let clock = Date.parse(CREATED);
    const calls: string[] = [];
    const states: CheckpointState[] = [];
    const store = {
      checkpoint: (now: string) => {
        calls.push(now);
        const next = results.shift();
        return next ? next() : Promise.resolve("unchanged" as const);
      },
    };
    const scheduled = new CheckpointScheduler(
      store,
      () => new Date(clock).toISOString(),
      (state) => states.push(state),
    );
    return {
      scheduled,
      calls,
      states,
      advance: (minutes: number) => {
        clock += minutes * 60 * 1000;
      },
    };
  }

  test("saves ask for at most one checkpoint per five minutes", async () => {
    const { scheduled, calls, advance } = scheduler([]);
    scheduled.saved();
    await scheduled.run();
    advance(4);
    scheduled.saved();
    expect(calls).toHaveLength(1);
    advance(1);
    scheduled.saved();
    await scheduled.run();
    expect(calls).toHaveLength(2);
  });

  test("one request runs at a time", async () => {
    let finish = () => {};
    const { scheduled, calls, states } = scheduler([
      () =>
        new Promise((resolve) => {
          finish = () => resolve("created");
        }),
    ]);
    const first = scheduled.run();
    const second = scheduled.run();
    expect(second).toBe(first);
    finish();
    await first;
    expect(calls).toHaveLength(1);
    expect(states).toEqual([{ kind: "done", result: "created" }]);
  });

  test("failures are reported, including full storage, and never thrown", async () => {
    const quota = Object.assign(new Error("full"), {
      name: "QuotaExceededError",
    });
    const { scheduled, states } = scheduler([
      () => Promise.reject(quota),
      () => Promise.reject(new Error("aborted")),
    ]);
    await scheduled.run();
    await scheduled.run();
    expect(states).toEqual([
      { kind: "failed", quota: true },
      { kind: "failed", quota: false },
    ]);
  });
});
