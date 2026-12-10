import type { PrintArtifact } from "./artifact";
import type { PrintInput } from "./print-input";

/** Changes arriving within this delay are combined into one PDF. */
export const PRINT_COALESCE_MS = 1000;

export type PrintStage =
  { stage: "laying-out"; pass: number } | { stage: "checking"; pass: number };
export type PrintGenerator = (
  input: PrintInput,
  options: { signal: AbortSignal; progress(stage: PrintStage): void },
) => Promise<PrintArtifact>;
export interface PrintTimers {
  set(run: () => void, delay: number): unknown;
  clear(handle: unknown): void;
}

/** Which saved book a PDF shows, for labeling an earlier artifact. */
export interface ArtifactSource {
  revision: number;
}
export interface PublishedArtifact {
  artifact: PrintArtifact;
  source: ArtifactSource;
  /** When the PDF was finished (ISO 8601). */
  madeAt: string;
}
export type PrintActivity =
  | { kind: "idle" }
  | { kind: "waiting" }
  | { kind: "generating"; progress: PrintStage | undefined }
  | { kind: "failed"; message: string }
  | { kind: "cancelled" }
  /** No PDF can be made from the current book, such as with no chapters. */
  | { kind: "unavailable"; message: string };
export interface PrintSnapshot {
  activity: PrintActivity;
  /** The PDF of the current inputs, once made. */
  current: PublishedArtifact | undefined;
  /** An earlier PDF, offered only while the current one is not ready. */
  previous: PublishedArtifact | undefined;
}

interface Wanted {
  key: string;
  input: PrintInput;
  source: ArtifactSource;
}

/**
 * Publishes at most one PDF: the one for the latest requested inputs. A new
 * request supersedes and cancels older work, rapid requests are combined, and
 * a result whose key is no longer wanted is discarded, so an older PDF can
 * never replace or pose as a newer one.
 */
export class PrintService {
  private wanted: Wanted | undefined;
  private published: PublishedArtifact | undefined;
  private activity: PrintActivity = { kind: "idle" };
  private running: { key: string; controller: AbortController } | undefined;
  private timer: unknown;
  private listeners = new Set<() => void>();

  constructor(
    private readonly generate: PrintGenerator,
    private readonly timers: PrintTimers,
    private readonly now: () => string,
  ) {}

  snapshot(): PrintSnapshot {
    const current =
      this.published && this.published.artifact.key === this.wanted?.key
        ? this.published
        : undefined;
    return {
      activity: this.activity,
      current,
      previous: current ? undefined : this.published,
    };
  }
  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Ask for the PDF of `input`; `delay` combines it with later requests. */
  request(key: string, input: PrintInput, source: ArtifactSource, delay = 0) {
    // A later revision that prints identically is shown by the same PDF.
    if (this.published?.artifact.key === key)
      this.published = { ...this.published, source };
    if (key === this.wanted?.key && this.activity.kind !== "unavailable") {
      this.wanted = { key, input, source };
      this.set(this.activity);
      return;
    }
    this.wanted = { key, input, source };
    this.stop();
    if (this.published?.artifact.key === key) this.set({ kind: "idle" });
    else if (delay > 0) {
      this.timer = this.timers.set(() => this.start(), delay);
      this.set({ kind: "waiting" });
    } else this.start();
  }
  /** The current book cannot be printed; any earlier PDF stays offered. */
  unavailable(message: string): void {
    this.wanted = undefined;
    this.stop();
    this.set({ kind: "unavailable", message });
  }
  cancel(): void {
    if (this.activity.kind !== "generating" && this.activity.kind !== "waiting")
      return;
    this.stop();
    this.set({ kind: "cancelled" });
  }
  /** Start the wanted PDF now, after a failure or cancellation. */
  retry(): void {
    if (!this.wanted || this.running || this.snapshot().current) return;
    this.stop();
    this.start();
  }
  dispose(): void {
    this.stop();
    this.listeners.clear();
  }

  private stop(): void {
    if (this.timer !== undefined) this.timers.clear(this.timer);
    this.timer = undefined;
    this.running?.controller.abort();
    this.running = undefined;
  }
  private set(activity: PrintActivity): void {
    this.activity = activity;
    for (const listener of this.listeners) listener();
  }
  private start(): void {
    this.timer = undefined;
    const wanted = this.wanted;
    if (!wanted) return;
    const controller = new AbortController();
    const run = { key: wanted.key, controller };
    this.running = run;
    this.set({ kind: "generating", progress: undefined });
    void this.generate(wanted.input, {
      signal: controller.signal,
      progress: (progress) => {
        if (this.running === run) this.set({ kind: "generating", progress });
      },
    }).then(
      (artifact) => this.finish(run, artifact),
      (error: unknown) => this.fail(run, error),
    );
  }
  private finish(run: { key: string }, artifact: PrintArtifact): void {
    if (this.running !== run) return;
    this.running = undefined;
    if (artifact.key !== run.key) {
      this.set({
        kind: "failed",
        message:
          "The PDF did not match the book it was made for, so it was not used.",
      });
      return;
    }
    // A result is only ever published for the inputs still wanted.
    if (this.wanted?.key !== run.key) return;
    this.published = {
      artifact,
      source: this.wanted.source,
      madeAt: this.now(),
    };
    this.set({ kind: "idle" });
  }
  private fail(run: { key: string }, error: unknown): void {
    if (this.running !== run) return;
    this.running = undefined;
    this.set({
      kind: "failed",
      message:
        error instanceof Error && error.message
          ? error.message
          : "The PDF could not be made.",
    });
  }
}
