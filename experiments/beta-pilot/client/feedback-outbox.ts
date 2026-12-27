import type { FeedbackSubmission } from "../worker/schema";

/**
 * A reader's feedback draft and what happened when it was last sent. The
 * draft text is kept in every state until the service has issued a receipt.
 */
export type OutboxEntry =
  | { state: "draft"; submission: FeedbackSubmission }
  | {
      state: "unsent";
      submission: FeedbackSubmission;
      problem: string;
      retryable: boolean;
    }
  | {
      state: "sent";
      submission: FeedbackSubmission;
      receipt: { seq: number; receivedAt: string };
    };

/** Durable local storage for drafts, such as an IndexedDB table. */
export interface DraftStore {
  load(clientId: string): Promise<OutboxEntry | undefined>;
  save(entry: OutboxEntry): Promise<void>;
}

/** Sends a submission; resolves with a receipt or the reason it was refused. */
export type Send = (
  submission: FeedbackSubmission,
) => Promise<
  | { receipt: { seq: number; receivedAt: string } }
  | { status: number; body: unknown }
>;

const UNSENT = "Not sent. Your draft is saved on this device.";

/** What to tell the reader about a refusal; never a reason to drop the draft. */
export function unsentProblem(
  status: number,
  body: unknown,
): { problem: string; retryable: boolean } {
  const code =
    typeof body === "object" && body && "error" in body
      ? String(body.error)
      : "";
  if (code === "round-closed")
    return {
      problem: `${UNSENT} This round has closed, so it can no longer be sent.`,
      retryable: false,
    };
  if (
    code === "storage-refused" ||
    code === "platform" ||
    status === 0 ||
    status >= 500 ||
    status === 429
  )
    return {
      problem: `${UNSENT} The service is busy or unavailable. Try again later.`,
      retryable: true,
    };
  return {
    problem: `${UNSENT} The service did not accept it (${code || status}).`,
    retryable: false,
  };
}

/**
 * Save a draft, then try to send it. The entry is written before any network
 * request, so a refusal, an outage or closing the page cannot lose it.
 */
export class FeedbackOutbox {
  constructor(
    private readonly store: DraftStore,
    private readonly send: Send,
  ) {}

  async submit(submission: FeedbackSubmission): Promise<OutboxEntry> {
    const existing = await this.store.load(submission.clientId);
    if (existing?.state === "sent") return existing;
    await this.store.save({ state: "draft", submission });
    return this.deliver(submission);
  }

  /** Retry with the same client ID, so a lost reply cannot duplicate it. */
  async retry(clientId: string): Promise<OutboxEntry | undefined> {
    const entry = await this.store.load(clientId);
    if (!entry || entry.state === "sent") return entry;
    return this.deliver(entry.submission);
  }

  private async deliver(submission: FeedbackSubmission): Promise<OutboxEntry> {
    let entry: OutboxEntry;
    try {
      const result = await this.send(submission);
      entry =
        "receipt" in result
          ? { state: "sent", submission, receipt: result.receipt }
          : {
              state: "unsent",
              submission,
              ...unsentProblem(result.status, result.body),
            };
    } catch {
      entry = { state: "unsent", submission, ...unsentProblem(0, undefined) };
    }
    await this.store.save(entry);
    return entry;
  }
}

/** An in-memory store standing in for IndexedDB in the harness. */
export class MemoryDraftStore implements DraftStore {
  readonly entries = new Map<string, OutboxEntry>();
  async load(clientId: string) {
    const entry = this.entries.get(clientId);
    return entry && structuredClone(entry);
  }
  async save(entry: OutboxEntry) {
    this.entries.set(entry.submission.clientId, structuredClone(entry));
  }
}
