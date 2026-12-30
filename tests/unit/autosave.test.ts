import { expect, test } from "vitest";
import {
  AUTOSAVE_DELAY_MS,
  RETRY_DELAYS_MS,
  canRetrySave,
  createAutosave,
  retryDelay,
  type AutosaveTarget,
  type AutosaveTimers,
} from "../../src/features/book/autosave";

/** A manual clock: timers run only when the test advances it. */
function clock() {
  let now = 0;
  let next = 0;
  const pending = new Map<number, { at: number; run: () => void }>();
  const timers: AutosaveTimers = {
    set(run, delay) {
      pending.set(++next, { at: now + delay, run });
      return next;
    },
    clear(handle) {
      pending.delete(handle as number);
    },
  };
  return {
    timers,
    /** The waits of timers still pending, from now. */
    waits: () => [...pending.values()].map((timer) => timer.at - now),
    async advance(ms: number) {
      now += ms;
      for (const [id, timer] of [...pending])
        if (timer.at <= now) {
          pending.delete(id);
          timer.run();
        }
      // Let the awaited flush settle before the test looks again.
      for (let turn = 0; turn < 5; turn++) await Promise.resolve();
    },
  };
}

/** A save target whose storage can be broken and repaired. */
function target() {
  let broken = false;
  let saves = 0;
  const state: {
    status: AutosaveTarget["state"]["status"];
    access: "editable" | "read-only";
    conflict?: AutosaveTarget["state"]["conflict"];
  } = { status: "unsaved", access: "editable" };
  return {
    state,
    get saves() {
      return saves;
    },
    breakStorage: (value: boolean) => (broken = value),
    async flush() {
      saves++;
      state.status = broken ? "failed" : "saved";
    },
  };
}

test("a change saves once after a short pause", async () => {
  const time = clock();
  const session = target();
  const autosave = createAutosave(session, undefined, time.timers);
  autosave.schedule();
  autosave.schedule();
  await time.advance(AUTOSAVE_DELAY_MS - 1);
  expect(session.saves).toBe(0);
  await time.advance(1);
  expect(session.saves).toBe(1);
  expect(time.waits()).toEqual([]);
});

test("a failed save is retried with growing waits until it succeeds", async () => {
  const time = clock();
  const session = target();
  const changes: boolean[] = [];
  const autosave = createAutosave(
    session,
    () => changes.push(autosave.retrying),
    time.timers,
  );
  session.breakStorage(true);
  autosave.schedule();
  await time.advance(AUTOSAVE_DELAY_MS);
  expect(session.state.status).toBe("failed");
  expect(autosave.retrying).toBe(true);
  expect(time.waits()).toEqual([RETRY_DELAYS_MS[0]]);
  await time.advance(RETRY_DELAYS_MS[0]);
  expect(time.waits()).toEqual([RETRY_DELAYS_MS[1]]);
  session.breakStorage(false);
  await time.advance(RETRY_DELAYS_MS[1]);
  expect(session.state.status).toBe("saved");
  expect(session.saves).toBe(3);
  expect(autosave.retrying).toBe(false);
  expect(time.waits()).toEqual([]);
  expect(changes).toEqual([true, true, false]);
});

test("an edit after a failure saves again shortly, keeping the backoff", async () => {
  const time = clock();
  const session = target();
  const autosave = createAutosave(session, undefined, time.timers);
  session.breakStorage(true);
  autosave.schedule();
  await time.advance(AUTOSAVE_DELAY_MS);
  autosave.schedule();
  expect(autosave.retrying).toBe(false);
  expect(time.waits()).toEqual([AUTOSAVE_DELAY_MS]);
  await time.advance(AUTOSAVE_DELAY_MS);
  expect(session.saves).toBe(2);
  expect(time.waits()).toEqual([RETRY_DELAYS_MS[1]]);
});

test("Retry saves at once and replaces the planned retry", async () => {
  const time = clock();
  const session = target();
  const autosave = createAutosave(session, undefined, time.timers);
  session.breakStorage(true);
  autosave.schedule();
  await time.advance(AUTOSAVE_DELAY_MS);
  session.breakStorage(false);
  await autosave.retryNow();
  expect(session.state.status).toBe("saved");
  expect(time.waits()).toEqual([]);
});

test("conflicts and read-only tabs are never retried automatically", async () => {
  expect(canRetrySave({ status: "failed", access: "editable" })).toBe(true);
  expect(canRetrySave({ status: "failed", access: "read-only" })).toBe(false);
  expect(canRetrySave({ status: "saved", access: "editable" })).toBe(false);
  const time = clock();
  const session = target();
  const autosave = createAutosave(session, undefined, time.timers);
  session.breakStorage(true);
  session.state.access = "read-only";
  autosave.schedule();
  await time.advance(AUTOSAVE_DELAY_MS);
  expect(autosave.retrying).toBe(false);
  expect(time.waits()).toEqual([]);
});

test("the wait stops growing at its longest step", () => {
  expect(retryDelay(-1)).toBe(RETRY_DELAYS_MS[0]);
  expect(retryDelay(RETRY_DELAYS_MS.length + 4)).toBe(RETRY_DELAYS_MS.at(-1));
});

test("disposing cancels pending saves and retries", async () => {
  const time = clock();
  const session = target();
  const autosave = createAutosave(session, undefined, time.timers);
  autosave.schedule();
  autosave.dispose();
  autosave.schedule();
  await time.advance(AUTOSAVE_DELAY_MS);
  await autosave.retryNow();
  expect(session.saves).toBe(0);
});
