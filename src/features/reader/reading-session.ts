import {
  openReadingState,
  type ReadingPosition,
  type ReadingPreferences,
  type ReadingState,
  type ReadingStore,
} from "./reading-state";

export type ReadingSaveStatus = "saved" | "unsaved" | "saving" | "failed";
/**
 * Delay that coalesces scroll-driven position changes into one write. Kept
 * short because a write started while a page unloads may not complete.
 */
export const READING_SAVE_DELAY_MS = 250;

export interface ReadingTimers {
  set(run: () => void, delay: number): unknown;
  clear(handle: unknown): void;
}
const browserTimers: ReadingTimers = {
  set: (run, delay) => setTimeout(run, delay),
  clear: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);

/**
 * The remembered reading state of one book. Changes apply immediately in
 * memory and are written after a short delay; a failed write keeps the
 * latest state and is retried by the next change or flush.
 */
export class ReadingSession {
  private state: ReadingState;
  private written: ReadingState | undefined;
  private timer: unknown;
  private running: Promise<void> | undefined;
  private listeners = new Set<() => void>();
  status: ReadingSaveStatus = "saved";
  /**
   * The stored state was present but invalid, so defaults are in use. It
   * clears once a valid state has been written in its place.
   */
  unreadable: boolean;

  private constructor(
    private readonly store: ReadingStore,
    readonly bookId: string,
    raw: unknown,
    private readonly timers: ReadingTimers,
  ) {
    const opened = openReadingState(raw);
    this.state = opened.state;
    this.unreadable = opened.kind === "unreadable";
    if (opened.kind === "stored") this.written = opened.state;
  }

  static async open(
    store: ReadingStore,
    bookId: string,
    timers: ReadingTimers = browserTimers,
  ): Promise<ReadingSession> {
    return new ReadingSession(store, bookId, await store.load(bookId), timers);
  }

  get preferences(): ReadingPreferences {
    return this.state.preferences;
  }
  get position(): ReadingPosition | null {
    return this.state.position;
  }
  /** A deliberate settings change is written at once, not after a delay. */
  setPreferences(preferences: ReadingPreferences): void {
    this.change({ ...this.state, preferences: { ...preferences } });
    void this.flush();
  }
  setPosition(position: ReadingPosition | null): void {
    this.change({ ...this.state, position: position && { ...position } });
  }
  get fixed(): ReadingState["fixed"] {
    return this.state.fixed;
  }
  setFixed(fixed: ReadingState["fixed"]): void {
    this.change({ ...this.state, fixed });
  }
  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Write the latest state now, waiting for any write in progress. */
  async flush(): Promise<void> {
    this.timers.clear(this.timer);
    this.timer = undefined;
    while (this.running) await this.running;
    if (same(this.state, this.written)) return;
    const state = this.state;
    this.setStatus("saving");
    this.running = this.store.save(this.bookId, state).then(
      () => {
        this.written = state;
        this.unreadable = false;
        this.setStatus(same(this.state, state) ? "saved" : "unsaved");
      },
      (error: unknown) => {
        console.error(
          "Reading place could not be saved",
          error instanceof Error ? error.name : "Unknown error",
        );
        this.setStatus("failed");
      },
    );
    try {
      await this.running;
    } finally {
      this.running = undefined;
    }
    if (this.status === "unsaved") this.schedule();
  }

  dispose(): void {
    this.timers.clear(this.timer);
    this.listeners.clear();
  }

  private change(next: ReadingState): void {
    if (same(next, this.state)) return;
    this.state = next;
    if (this.status !== "saving") this.setStatus("unsaved");
    this.schedule();
  }
  private schedule(): void {
    this.timers.clear(this.timer);
    this.timer = this.timers.set(() => {
      this.timer = undefined;
      void this.flush();
    }, READING_SAVE_DELAY_MS);
  }
  private setStatus(status: ReadingSaveStatus): void {
    this.status = status;
    for (const listener of this.listeners) listener();
  }
}
