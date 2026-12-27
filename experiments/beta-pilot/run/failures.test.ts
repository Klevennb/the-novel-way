import { readFileSync, readdirSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import {
  prepareRound,
  WHOLE_MANUSCRIPT,
} from "../../../src/features/beta-reading";
import { FeedbackOutbox, MemoryDraftStore } from "../client/feedback-outbox";
import {
  expectOk,
  PilotClient,
  shareVersion,
  type Fetcher,
} from "../client/pilot-client";
import {
  pilotQuestions,
  planUpload,
  type UploadPlan,
} from "../client/round-upload";
import {
  pilotBook,
  pilotPictures,
  revisedPilotBook,
  type BookShape,
} from "../fixtures/pilot-book";
import { syncFeedback } from "./archive";
import { newRound, startPilot, type PilotTarget } from "./harness";
import { chapterResponse, openRound, sendWith } from "./reader-session";

const SHAPE: BookShape = { words: 6000, chapters: 6, pictures: 3 };
const draft = { name: "Failure drills", selection: WHOLE_MANUSCRIPT };
let target: PilotTarget;
let plan: UploadPlan;

beforeAll(async () => {
  target = await startPilot();
  const prepared = prepareRound(pilotBook(SHAPE), draft);
  const pictures = new Map(
    pilotPictures(SHAPE).map((p) => [
      p.assetId,
      { mediaType: p.mediaType, bytes: p.bytes },
    ]),
  );
  plan = await planUpload(prepared, pictures, pilotQuestions(prepared));
}, 120_000);
afterAll(() => target?.dispose());

/** A round with one published version and two readers. */
async function publishedRound() {
  const client = target.client();
  const round = await newRound(client, draft.name, 2);
  expect(
    await shareVersion(client, round.roundId, round.authorKey, plan),
  ).toEqual({ published: 1 });
  return { ...round, client };
}

const chapterPath = (sha: string) => `/read/chapters/${sha}`;
const firstChapter = () => plan.chapters[0]?.sha256 ?? "";

describe("access stays protected", () => {
  test("requests without the pilot secret learn nothing", async () => {
    const stranger = new PilotClient(
      target.base,
      "wrong-secret",
      target.fetcher,
    );
    for (const [method, path] of [
      ["GET", "/read/manifest"],
      ["POST", "/rounds"],
      ["GET", "/pilot/ping"],
    ] as const) {
      const result = await stranger.call(path, method, path);
      expect(result.status).toBe(404);
      expect(result.body).toEqual({ error: "not-found" });
    }
  });

  test("a reader or author of one round cannot reach another round's parts, even by hash", async () => {
    const first = await publishedRound();
    const second = await publishedRound();
    const pictures = new Map(
      pilotPictures(SHAPE).map((p) => [
        p.assetId,
        { mediaType: p.mediaType, bytes: p.bytes },
      ]),
    );
    const revised = await planUpload(
      prepareRound(revisedPilotBook(SHAPE), draft),
      pictures,
      [],
    );
    expect(
      await shareVersion(
        second.client,
        second.roundId,
        second.authorKey,
        revised,
      ),
    ).toEqual({ published: 2 });
    const known = new Set(plan.chapters.map((part) => part.sha256));
    const onlyInSecond =
      revised.chapters.find((part) => !known.has(part.sha256))?.sha256 ?? "";
    const [firstReader] = first.tokens;
    const [secondReader] = second.tokens;
    expect(
      (
        await second.client.call("read", "GET", chapterPath(onlyInSecond), {
          credential: secondReader,
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await first.client.call("read", "GET", chapterPath(onlyInSecond), {
          credential: firstReader,
        })
      ).body,
    ).toEqual({
      error: "not-shared",
    });
    const other = await first.client.call(
      "versions",
      "GET",
      `/rounds/${first.roundId}/versions`,
      {
        credential: second.authorKey,
      },
    );
    expect(other).toMatchObject({
      status: 404,
      body: { error: "round-not-found" },
    });
  });

  test("uploaded parts stay unreadable until a version publishes them", async () => {
    const client = target.client();
    const round = await newRound(client, draft.name, 1);
    const [part] = plan.chapters;
    const [token] = round.tokens;
    if (!part) throw new Error("No chapter");
    await client.call(
      "upload",
      "PUT",
      `/rounds/${round.roundId}/chapters/${part.sha256}`,
      {
        credential: round.authorKey,
        body: part.body,
        type: "application/json",
      },
    );
    expect(
      (
        await client.call("read", "GET", chapterPath(part.sha256), {
          credential: token,
        })
      ).body,
    ).toEqual({
      error: "not-shared",
    });
    expect(
      (
        await client.call("open", "GET", "/read/manifest", {
          credential: token,
        })
      ).body,
    ).toEqual({
      error: "nothing-shared-yet",
    });
  });

  test("every response is private and a later uncredentialed request gets nothing", async () => {
    const round = await publishedRound();
    const [token] = round.tokens;
    const path = `${target.base}${chapterPath(firstChapter())}`;
    const authorized = await target.fetcher(path, {
      headers: { authorization: `Pilot ${target.secret} ${token}` },
    });
    expect(authorized.status).toBe(200);
    expect(authorized.headers.get("cache-control")).toBe("private, no-store");
    const anonymous = await target.fetcher(path, {
      headers: { authorization: `Pilot ${target.secret}` },
    });
    expect(anonymous.status).toBe(401);
    expect(await anonymous.text()).not.toContain("lantern");
    for (const response of [authorized, anonymous])
      expect(response.headers.get("cf-cache-status")).not.toBe("HIT");
  });

  test("closing a round ends reading and submission, keeping the reader's draft", async () => {
    const round = await publishedRound();
    const [token] = round.tokens;
    if (!token) throw new Error("No reader");
    const opened = await openRound(round.client, token);
    await round.client.call("close", "POST", `/rounds/${round.roundId}/close`, {
      credential: round.authorKey,
    });
    expect(
      (
        await round.client.call("read", "GET", chapterPath(firstChapter()), {
          credential: token,
        })
      ).status,
    ).toBe(410);
    const outbox = new FeedbackOutbox(
      new MemoryDraftStore(),
      sendWith(round.client, token),
    );
    const entry = await outbox.submit(
      chapterResponse(1, "chapter-0", opened.manifest),
    );
    expect(entry).toMatchObject({ state: "unsent", retryable: false });
  });

  test("an oversized chapter is refused before storage", async () => {
    const client = target.client();
    const round = await newRound(client, draft.name, 0);
    const huge = new TextEncoder().encode("x".repeat(1_900_001));
    const result = await client.call(
      "upload",
      "PUT",
      `/rounds/${round.roundId}/chapters/${"0".repeat(64)}`,
      {
        credential: round.authorKey,
        body: huge,
        type: "application/json",
      },
    );
    expect(result.status).toBe(413);
    expect(client.observations.at(-1)?.usage?.d1RowsWritten).toBe(0);
  });

  test("the Worker never logs, and its deployment keeps observability off", () => {
    const directory = new URL("../worker/", import.meta.url);
    for (const file of readdirSync(directory))
      expect(readFileSync(new URL(file, directory), "utf8")).not.toMatch(
        /console\./,
      );
    const config = readFileSync(
      new URL("../wrangler.jsonc", import.meta.url),
      "utf8",
    );
    expect(config).toContain(
      '"observability": { "enabled": false, "logs": { "enabled": false } }',
    );
  });
});

describe.runIf(process.env.PILOT_URL === undefined)(
  "refused storage fails safely (local faults)",
  () => {
    const fault = (kind: string) => ({ "x-pilot-fault": kind });

    test("a refused picture upload leaves the round unpublished, and a retry completes it", async () => {
      const client = target.client();
      const round = await newRound(client, draft.name, 1);
      const [token] = round.tokens;
      const stopped = await shareVersion(
        client,
        round.roundId,
        round.authorKey,
        plan,
        6,
        fault("kv.write"),
      );
      expect(stopped.stopped).toMatchObject({
        status: 503,
        body: { error: "storage-refused", operation: "kv.write" },
      });
      expect(
        (
          await client.call("open", "GET", "/read/manifest", {
            credential: token,
          })
        ).body,
      ).toEqual({
        error: "nothing-shared-yet",
      });
      const retry = target.client();
      expect(
        await shareVersion(retry, round.roundId, round.authorKey, plan),
      ).toEqual({ published: 1 });
    });

    test("a refused publication stores no version, even with every part uploaded", async () => {
      const client = target.client();
      const round = await newRound(client, draft.name, 1);
      const [token] = round.tokens;
      const publish = (headers: Record<string, string>) =>
        client.call("publish", "POST", `/rounds/${round.roundId}/versions`, {
          credential: round.authorKey,
          body: JSON.stringify(plan.manifest),
          type: "application/json",
          headers,
        });
      const incomplete = await publish({});
      expect(incomplete).toMatchObject({
        status: 409,
        body: { error: "incomplete-version" },
      });
      // Upload every part and publish version 1; the refused attempt would be version 2.
      expect(
        await shareVersion(client, round.roundId, round.authorKey, plan),
      ).toEqual({ published: 1 });
      const refused = await publish(fault("d1.write"));
      expect(refused.status).toBe(503);
      const versions = expectOk(
        await client.call<{ versions: unknown[] }>(
          "versions",
          "GET",
          `/rounds/${round.roundId}/versions`,
          {
            credential: round.authorKey,
          },
        ),
        "versions",
      );
      expect(versions.versions).toHaveLength(1);
      expect((await openRound(client, token ?? "")).version).toBe(1);
    });

    test("refused feedback stays as an unsent draft and a retry stores exactly one copy", async () => {
      const round = await publishedRound();
      const [token] = round.tokens;
      if (!token) throw new Error("No reader");
      const opened = await openRound(round.client, token);
      const store = new MemoryDraftStore();
      let headers: Record<string, string> = fault("d1.write");
      const outbox = new FeedbackOutbox(store, (submission) =>
        sendWith(round.client, token, headers)(submission),
      );
      const submission = chapterResponse(1, "chapter-0", opened.manifest);
      expect(await outbox.submit(submission)).toMatchObject({
        state: "unsent",
        retryable: true,
        submission,
      });
      headers = {};
      expect(await outbox.retry(submission.clientId)).toMatchObject({
        state: "sent",
      });
      // A reply lost after storage: the same client ID returns the same receipt.
      const again = await sendWith(round.client, token)(submission);
      const stored = await syncFeedback(
        round.client,
        round.roundId,
        round.authorKey,
      );
      expect(stored.feedback).toHaveLength(1);
      expect(again).toEqual({
        receipt: {
          seq: stored.feedback[0]?.seq,
          receivedAt: stored.feedback[0]?.receivedAt,
        },
      });
    });

    test("a refused read returns no content and nothing cacheable", async () => {
      const round = await publishedRound();
      const [token] = round.tokens;
      const response = await target.fetcher(
        `${target.base}${chapterPath(firstChapter())}`,
        {
          headers: {
            authorization: `Pilot ${target.secret} ${token}`,
            ...fault("d1.read"),
          },
        },
      );
      expect(response.status).toBe(503);
      expect(response.headers.get("cache-control")).toBe("private, no-store");
      expect(await response.json()).toMatchObject({
        error: "storage-refused",
        operation: "d1.read",
        retryable: true,
      });
    });

    test("a platform refusal page, like error 1027, keeps the draft unsent", async () => {
      const round = await publishedRound();
      const [token] = round.tokens;
      if (!token) throw new Error("No reader");
      const opened = await openRound(round.client, token);
      const platform: Fetcher = async () =>
        new Response("<html>error code: 1027</html>", {
          status: 429,
          headers: { "content-type": "text/html" },
        });
      const refusing = new PilotClient(target.base, target.secret, platform);
      const outbox = new FeedbackOutbox(
        new MemoryDraftStore(),
        sendWith(refusing, token),
      );
      const entry = await outbox.submit({
        ...chapterResponse(1, "chapter-0", opened.manifest),
        clientId: randomUUID(),
      });
      expect(entry).toMatchObject({ state: "unsent", retryable: true });
    });
  },
);
