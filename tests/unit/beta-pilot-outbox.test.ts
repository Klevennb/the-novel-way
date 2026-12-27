import { describe, expect, test } from "vitest";
import {
  FeedbackOutbox,
  MemoryDraftStore,
  unsentProblem,
  type Send,
} from "../../experiments/beta-pilot/client/feedback-outbox";
import type { FeedbackSubmission } from "../../experiments/beta-pilot/worker/schema";

const submission: FeedbackSubmission = {
  clientId: "8b7c9a40-1d2e-4f3a-9b8c-7d6e5f4a3b2c",
  version: 1,
  chapterId: "chapter-3",
  text: "The harbour scene dragged a little for me.",
  answers: [{ questionId: "pace", value: 3 }],
};
const receipt = { seq: 7, receivedAt: "2026-12-26T12:00:00.000Z" };

describe("feedback outbox", () => {
  test("keeps an unsent draft with a visible retry path when storage is refused", async () => {
    const store = new MemoryDraftStore();
    const responses: Awaited<ReturnType<Send>>[] = [
      { status: 503, body: { error: "storage-refused", reason: "limit" } },
      { receipt },
    ];
    const sent: FeedbackSubmission[] = [];
    const outbox = new FeedbackOutbox(store, async (value) => {
      sent.push(value);
      const next = responses.shift();
      if (!next) throw new Error("No response queued");
      return next;
    });

    const first = await outbox.submit(submission);
    expect(first).toMatchObject({
      state: "unsent",
      retryable: true,
      submission,
    });
    expect(first.state === "unsent" && first.problem).toMatch(
      /Not sent\. Your draft is saved/,
    );
    expect(await store.load(submission.clientId)).toEqual(first);

    const retried = await outbox.retry(submission.clientId);
    expect(retried).toEqual({ state: "sent", submission, receipt });
    // Both attempts carried the same client ID, so the service stores one copy.
    expect(sent.map((value) => value.clientId)).toEqual([
      submission.clientId,
      submission.clientId,
    ]);
  });

  test("saves the draft before sending, so a crash mid-request cannot lose it", async () => {
    const store = new MemoryDraftStore();
    let seenDuringSend: unknown;
    const outbox = new FeedbackOutbox(store, async () => {
      seenDuringSend = await store.load(submission.clientId);
      throw new TypeError("Failed to fetch");
    });
    const entry = await outbox.submit(submission);
    expect(seenDuringSend).toEqual({ state: "draft", submission });
    expect(entry).toMatchObject({ state: "unsent", retryable: true });
  });

  test("does not resend feedback that already has a receipt", async () => {
    const store = new MemoryDraftStore();
    let calls = 0;
    const outbox = new FeedbackOutbox(store, async () => {
      calls++;
      return { receipt };
    });
    await outbox.submit(submission);
    await outbox.submit(submission);
    expect(await outbox.retry(submission.clientId)).toMatchObject({
      state: "sent",
    });
    expect(calls).toBe(1);
    expect(await outbox.retry("unknown")).toBeUndefined();
  });

  test.each([
    [429, { error: "platform", text: "error code: 1027" }, true],
    [503, { error: "storage-refused" }, true],
    [0, undefined, true],
    [410, { error: "round-closed" }, false],
    [400, { error: "invalid-feedback" }, false],
  ])(
    "explains status %i without discarding the draft",
    (status, body, retryable) => {
      const result = unsentProblem(status, body);
      expect(result.retryable).toBe(retryable);
      expect(result.problem).toMatch(
        /^Not sent\. Your draft is saved on this device\./,
      );
    },
  );
});
