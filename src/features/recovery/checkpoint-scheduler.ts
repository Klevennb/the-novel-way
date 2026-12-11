import { isQuotaFailure } from "../../shared/primitives/storage-errors";
import {
  RETENTION_POLICY,
  type CheckpointResult,
  type RestorePointStore,
} from "./restore-points";

export type CheckpointState =
  | { kind: "idle" }
  | { kind: "done"; result: CheckpointResult }
  | { kind: "failed"; quota: boolean };

const INTERVAL_MS = RETENTION_POLICY.checkpointMinutes * 60 * 1000;

/**
 * Asks the store for a checkpoint after committed saves, at most once per
 * policy interval, one request at a time. Failures are reported, never
 * thrown into the save path, and retried after the next interval.
 */
export class CheckpointScheduler {
  private lastAttempt?: number;
  private running?: Promise<void>;
  constructor(
    private readonly store: Pick<RestorePointStore, "checkpoint">,
    private readonly now: () => string,
    private readonly report: (state: CheckpointState) => void,
  ) {}
  /** A save committed; checkpoint if the interval has passed. */
  saved(): void {
    const now = Date.parse(this.now());
    if (this.lastAttempt !== undefined && now - this.lastAttempt < INTERVAL_MS)
      return;
    void this.run();
  }
  /** Checkpoint and prune now, unless a request is already running. */
  run(): Promise<void> {
    if (this.running) return this.running;
    const now = this.now();
    this.lastAttempt = Date.parse(now);
    this.running = this.store
      .checkpoint(now)
      .then(
        (result) => this.report({ kind: "done", result }),
        (error: unknown) => {
          console.error(
            "Restore point checkpoint failed",
            error instanceof Error ? error.name : "Unknown error",
          );
          this.report({
            kind: "failed",
            quota: isQuotaFailure(error),
          });
        },
      )
      .finally(() => {
        this.running = undefined;
      });
    return this.running;
  }
}
