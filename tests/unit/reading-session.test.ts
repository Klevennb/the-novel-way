import { describe, expect, test, vi } from "vitest";
import {
  defaultReadingPreferences,
  openReadingState,
  READING_SAVE_DELAY_MS,
  ReadingSession,
  readingPreferencesSchema,
  type ReadingPosition,
  type ReadingState,
  type ReadingStore,
  type ReadingTimers,
} from "../../src/features/reader";

class MemoryStore implements ReadingStore {
  rows = new Map<string, unknown>();
  writes: ReadingState[] = [];
  failNext = 0;
  async load(bookId: string) {
    return structuredClone(this.rows.get(bookId));
  }
  async save(bookId: string, state: ReadingState) {
    if (this.failNext > 0) {
      this.failNext--;
      throw new DOMException("Quota", "QuotaExceededError");
    }
    this.writes.push(structuredClone(state));
    this.rows.set(bookId, structuredClone(state));
  }
}
/** Deterministic timers: nothing runs until the test advances them. */
function manualTimers() {
  const pending = new Map<number, { run: () => void; delay: number }>();
  let next = 0;
  const timers: ReadingTimers = {
    set: (run, delay) => {
      pending.set(++next, { run, delay });
      return next;
    },
    clear: (handle) => {
      pending.delete(handle as number);
    },
  };
  return {
    timers,
    pending,
    async runAll() {
      const due = [...pending.values()];
      pending.clear();
      for (const timer of due) timer.run();
      await vi.waitFor(() => undefined);
      await new Promise((resolve) => setTimeout(resolve, 0));
    },
  };
}
const place: ReadingPosition = {
  chapterId: "c1",
  chapterIndex: 0,
  blockId: "p2",
  blockIndex: 1,
  offset: 12,
};

describe("validating stored reading state", () => {
  test("uses defaults when nothing or something unreadable is stored", () => {
    expect(openReadingState(undefined)).toMatchObject({ kind: "default" });
    expect(openReadingState(null)).toMatchObject({ kind: "default" });
    const broken = openReadingState({ preferences: { size: 400 } });
    expect(broken.kind).toBe("unreadable");
    expect(broken.state).toEqual({
      preferences: defaultReadingPreferences,
      position: null,
    });
    expect(
      openReadingState({
        preferences: defaultReadingPreferences,
        position: { ...place, extra: true },
      }).kind,
    ).toBe("unreadable");
  });

  test("bounds typography to readable ranges", () => {
    const valid = { ...defaultReadingPreferences };
    expect(readingPreferencesSchema.safeParse(valid).success).toBe(true);
    for (const change of [
      { size: 13 },
      { size: 33 },
      { lineHeight: 1.1 },
      { measure: 49 },
      { paragraphSpacing: -1 },
      { font: "cursive" },
    ])
      expect(
        readingPreferencesSchema.safeParse({ ...valid, ...change }).success,
      ).toBe(false);
  });
});

describe("remembering reading state", () => {
  test("coalesces position changes into one delayed write", async () => {
    const store = new MemoryStore();
    const clock = manualTimers();
    const session = await ReadingSession.open(store, "book", clock.timers);
    expect(session.status).toBe("saved");
    session.setPosition(place);
    session.setPosition({ ...place, offset: 20 });
    expect(session.status).toBe("unsaved");
    expect([...clock.pending.values()].map((timer) => timer.delay)).toEqual([
      READING_SAVE_DELAY_MS,
    ]);
    expect(store.writes).toEqual([]);
    await clock.runAll();
    expect(store.writes).toEqual([
      {
        preferences: defaultReadingPreferences,
        position: { ...place, offset: 20 },
      },
    ]);
    expect(session.status).toBe("saved");
  });

  test("writes a settings change at once, with the current place", async () => {
    const store = new MemoryStore();
    const clock = manualTimers();
    const session = await ReadingSession.open(store, "book", clock.timers);
    session.setPosition(place);
    session.setPreferences({ ...defaultReadingPreferences, size: 24 });
    await vi.waitFor(() => expect(store.writes).toHaveLength(1));
    expect(store.writes[0]).toEqual({
      preferences: { ...defaultReadingPreferences, size: 24 },
      position: place,
    });
    expect(clock.pending.size).toBe(0);
    expect(session.status).toBe("saved");
  });

  test("reopens what was saved and skips unchanged writes", async () => {
    const store = new MemoryStore();
    const first = await ReadingSession.open(
      store,
      "book",
      manualTimers().timers,
    );
    first.setPosition(place);
    await first.flush();
    const reopened = await ReadingSession.open(
      store,
      "book",
      manualTimers().timers,
    );
    expect(reopened.position).toEqual(place);
    expect(reopened.unreadable).toBe(false);
    reopened.setPosition(place);
    await reopened.flush();
    expect(store.writes).toHaveLength(1);
    const other = await ReadingSession.open(
      store,
      "other",
      manualTimers().timers,
    );
    expect(other.position).toBeNull();
  });

  test("keeps the latest state after a failed write and retries it", async () => {
    const store = new MemoryStore();
    store.failNext = 1;
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const session = await ReadingSession.open(
      store,
      "book",
      manualTimers().timers,
    );
    const statuses: string[] = [];
    session.subscribe(() => statuses.push(session.status));
    session.setPosition(place);
    await session.flush();
    expect(session.status).toBe("failed");
    expect(session.position).toEqual(place);
    expect(errors).toHaveBeenCalledWith(
      "Reading place could not be saved",
      "QuotaExceededError",
    );
    await session.flush();
    expect(store.writes).toEqual([
      { preferences: defaultReadingPreferences, position: place },
    ]);
    expect(statuses).toEqual([
      "unsaved",
      "saving",
      "failed",
      "saving",
      "saved",
    ]);
    errors.mockRestore();
  });

  test("writes a change made during a write afterwards", async () => {
    const store = new MemoryStore();
    const clock = manualTimers();
    const session = await ReadingSession.open(store, "book", clock.timers);
    session.setPosition(place);
    const writing = session.flush();
    session.setPosition({ ...place, offset: 1 });
    expect(session.status).toBe("saving");
    await writing;
    expect(session.status).toBe("unsaved");
    await clock.runAll();
    expect(store.writes.map((state) => state.position?.offset)).toEqual([
      12, 1,
    ]);
    expect(session.status).toBe("saved");
  });

  test("starts from defaults when the stored state is unreadable", async () => {
    const store = new MemoryStore();
    store.rows.set("book", { preferences: "large" });
    const session = await ReadingSession.open(
      store,
      "book",
      manualTimers().timers,
    );
    expect(session.unreadable).toBe(true);
    expect(session.preferences).toEqual(defaultReadingPreferences);
    expect(store.rows.get("book")).toEqual({ preferences: "large" });
    session.setPosition(place);
    await session.flush();
    expect(store.rows.get("book")).toEqual({
      preferences: defaultReadingPreferences,
      position: place,
    });
    expect(session.unreadable).toBe(false);
    session.dispose();
  });
});

test("fixed artifact hints are optional, validated and saved with semantic position", async () => {
  const store = new MemoryStore();
  const session = await ReadingSession.open(store, "book");
  session.setPosition(place);
  session.setFixed({ artifactKey: "key", pageIndex: 3 });
  await session.flush();
  const reopened = await ReadingSession.open(store, "book");
  expect(reopened.fixed).toEqual({ artifactKey: "key", pageIndex: 3 });
  expect(reopened.position).toEqual(place);
  const stored = store.writes.at(-1);
  expect(
    openReadingState({
      ...stored,
      fixed: { artifactKey: "key", pageIndex: -1 },
    }).kind,
  ).toBe("unreadable");
  reopened.setFixed(undefined);
  await reopened.flush();
  expect(store.writes.at(-1)?.fixed).toBeUndefined();
  session.dispose();
  reopened.dispose();
});
