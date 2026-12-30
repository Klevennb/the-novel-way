import type { WritingState } from "./writing-session";

/** Pause after a change before saving, so a burst of typing saves once. */
export const AUTOSAVE_DELAY_MS = 300;
/**
 * Waits before each automatic retry of a failed save. The last wait repeats
 * until a save succeeds, so a long outage retries once a minute. The first
 * wait is long enough that a screen reader is not interrupted every second.
 */
export const RETRY_DELAYS_MS = [5_000, 15_000, 30_000, 60_000] as const;

export interface AutosaveTarget {
  readonly state: Pick<WritingState, "status" | "access" | "conflict">;
  flush(): Promise<void>;
}
export interface AutosaveTimers {
  set(run: () => void, delay: number): unknown;
  clear(handle: unknown): void;
}
export interface Autosave {
  /** A change was made: save shortly, even after an earlier failure. */
  schedule(): void;
  /** The author asked to retry: save now. */
  retryNow(): Promise<void>;
  /** Whether a failed save will be tried again without the author acting. */
  readonly retrying: boolean;
  dispose(): void;
}

const browserTimers: AutosaveTimers = {
  set: (run, delay) => setTimeout(run, delay),
  clear: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

/** The wait before retry number `attempt`, counted from zero. */
export function retryDelay(attempt: number): number {
  const last = RETRY_DELAYS_MS.length - 1;
  return RETRY_DELAYS_MS[Math.min(Math.max(attempt, 0), last)] ?? 0;
}

/**
 * A failure that saving again could fix. Read-only tabs and ownership or
 * revision conflicts need the author, so they are never retried.
 */
export function canRetrySave(state: AutosaveTarget["state"]): boolean {
  return (
    state.status === "failed" && state.access === "editable" && !state.conflict
  );
}

/**
 * Saves shortly after each change and keeps retrying a failed save with
 * growing waits, so one storage hiccup never stops saving for good.
 * `changed` runs when the retry plan changes, for the status display.
 */
export function createAutosave(
  target: AutosaveTarget,
  changed: () => void = () => {},
  timers: AutosaveTimers = browserTimers,
): Autosave {
  let handle: unknown;
  let failures = 0;
  let retrying = false;
  let disposed = false;
  const cancel = () => {
    if (handle !== undefined) timers.clear(handle);
    handle = undefined;
    retrying = false;
  };
  const start = (delay: number) => {
    handle = timers.set(() => {
      run().catch((error: unknown) =>
        console.error(
          "Autosave failed",
          error instanceof Error ? error.name : "Unknown error",
        ),
      );
    }, delay);
  };
  const run = async () => {
    cancel();
    await target.flush();
    if (disposed || handle !== undefined) return;
    if (target.state.status === "saved") failures = 0;
    else if (canRetrySave(target.state)) {
      start(retryDelay(failures++));
      retrying = true;
    }
    changed();
  };
  return {
    schedule() {
      if (disposed) return;
      cancel();
      start(AUTOSAVE_DELAY_MS);
    },
    retryNow: () => (disposed ? Promise.resolve() : run()),
    get retrying() {
      return retrying;
    },
    dispose() {
      disposed = true;
      cancel();
    },
  };
}
