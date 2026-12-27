import { randomUUID } from "node:crypto";
import {
  FeedbackOutbox,
  MemoryDraftStore,
  type Send,
} from "../client/feedback-outbox";
import { expectOk, type PilotClient } from "../client/pilot-client";
import type { FeedbackSubmission, VersionManifest } from "../worker/schema";

export interface ReaderManifest {
  reader: string;
  version: number;
  manifest: VersionManifest;
}

export const sendWith =
  (
    client: PilotClient,
    token: string,
    headers: Record<string, string> = {},
  ): Send =>
  async (submission) => {
    const result = await client.call<{ seq: number; receivedAt: string }>(
      "submit feedback",
      "POST",
      "/read/feedback",
      {
        credential: token,
        body: JSON.stringify(submission),
        type: "application/json",
        headers,
      },
    );
    return result.ok
      ? { receipt: result.body as { seq: number; receivedAt: string } }
      : { status: result.status, body: result.body };
  };

export async function openRound(
  client: PilotClient,
  token: string,
): Promise<ReaderManifest> {
  return expectOk(
    await client.call<ReaderManifest>("open round", "GET", "/read/manifest", {
      credential: token,
    }),
    "Opening the round",
  );
}

/** A chapter's answer, as a reader would write after finishing it. */
export function chapterResponse(
  version: number,
  chapterId: string,
  manifest: VersionManifest,
): FeedbackSubmission {
  const questions = manifest.questions.filter(
    (question) => question.after === chapterId,
  );
  return {
    clientId: randomUUID(),
    version,
    chapterId,
    text: `Notes on ${chapterId}: the pacing held, the harbour felt real.`,
    answers: questions.map((question) => ({
      questionId: question.id,
      value:
        question.kind === "rating"
          ? 4
          : question.kind === "yes-no-unsure"
            ? "no"
            : "A short answer.",
    })),
  };
}

export function endResponse(
  version: number,
  manifest: VersionManifest,
): FeedbackSubmission {
  return {
    clientId: randomUUID(),
    version,
    chapterId: null,
    text: "Overall, I wanted more of the lantern keeper.",
    answers: manifest.questions
      .filter((question) => question.after === "end")
      .map((question) => ({
        questionId: question.id,
        value:
          question.kind === "single-choice"
            ? (question.choices?.[0] ?? "")
            : "The quiet ending.",
      })),
  };
}

/**
 * Read chapters in order, fetching each picture they show the first time it
 * appears, and answer each chapter. Returns the receipts or unsent drafts.
 */
export async function readAndRespond(
  client: PilotClient,
  token: string,
  opened: ReaderManifest,
  chapterCount: number,
  fetchedPictures = new Set<string>(),
) {
  const outbox = new FeedbackOutbox(
    new MemoryDraftStore(),
    sendWith(client, token),
  );
  const entries = [];
  for (const chapter of opened.manifest.chapters.slice(0, chapterCount)) {
    const response = await client.call<{ pictures: Record<string, string> }>(
      "read chapter",
      "GET",
      `/read/chapters/${chapter.sha256}`,
      { credential: token },
    );
    const body = expectOk(response, "Reading a chapter");
    for (const sha of Object.values(body.pictures)) {
      if (fetchedPictures.has(sha)) continue;
      fetchedPictures.add(sha);
      const picture = await client.bytes(
        "read picture",
        `/read/pictures/${sha}`,
        token,
      );
      if (picture.status !== 200)
        throw new Error(`Reading a picture failed with ${picture.status}`);
    }
    entries.push(
      await outbox.submit(
        chapterResponse(opened.version, chapter.id, opened.manifest),
      ),
    );
  }
  return entries;
}
