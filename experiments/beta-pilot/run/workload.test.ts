import { mkdirSync, writeFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import {
  prepareRound,
  WHOLE_MANUSCRIPT,
} from "../../../src/features/beta-reading";
import {
  APP_LIMITS,
  decodeRoundBackup,
  encodeRoundBackup,
} from "../backup/round-backup";
import {
  runPool,
  shareVersion,
  type Observation,
  type PilotClient,
} from "../client/pilot-client";
import { pilotQuestions, planUpload } from "../client/round-upload";
import {
  PILOT_BOOK,
  pilotBook,
  pilotPictures,
  pilotSnapshot,
  revisedPilotBook,
} from "../fixtures/pilot-book";
import { FREE_TIER_SOURCES } from "../model/free-tier";
import {
  projectDay,
  projectStorage,
  unitCost,
  type Unit,
  type UnitCost,
} from "../model/projection";
import { ASSUMPTIONS, scenarios, storedRounds } from "../model/workload";
import { retrieveRound, syncFeedback } from "./archive";
import { newRound, startPilot, type PilotTarget } from "./harness";
import { FeedbackOutbox, MemoryDraftStore } from "../client/feedback-outbox";
import {
  endResponse,
  openRound,
  readAndRespond,
  sendWith,
} from "./reader-session";

const READERS = ASSUMPTIONS.readersPerAuthor;
const draft = { name: "Spring readers", selection: WHOLE_MANUSCRIPT };
const pictures = new Map(
  pilotPictures().map((p) => [
    p.assetId,
    { mediaType: p.mediaType, bytes: p.bytes },
  ]),
);

let target: PilotTarget;
const units: Partial<Record<Unit, UnitCost>> = {};
const notes: Record<string, unknown> = {};

const by = (observations: Observation[], operation: string) =>
  observations.filter((o) => o.operation === operation);
const d1Size = (observations: Observation[]) =>
  observations.findLast((o) => o.usage?.d1SizeAfter)?.usage?.d1SizeAfter ?? 0;
const percentile = (values: number[], p: number) =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length * p)] ?? 0;

async function measured<T>(
  unit: Unit,
  occurrences: number,
  run: (client: PilotClient) => Promise<T>,
) {
  const client = target.client();
  const result = await run(client);
  units[unit] = unitCost(client.observations, occurrences);
  return { result, observations: client.observations };
}

beforeAll(async () => {
  target = await startPilot();
}, 120_000);
afterAll(() => target?.dispose());

describe(`representative pilot path`, () => {
  let round: Awaited<ReturnType<typeof newRound>>;
  let sizeBefore = 0;
  let firstManifest: Awaited<ReturnType<typeof planUpload>>["manifest"];

  test("an author creates a round and invites readers", async () => {
    const client = target.client();
    round = await newRound(client, draft.name, READERS);
    units.createRound = unitCost(by(client.observations, "create round"));
    units.inviteReader = unitCost(
      by(client.observations, "invite reader"),
      READERS,
    );
    sizeBefore = d1Size(client.observations);
    expect(round.tokens).toHaveLength(READERS);
  });

  test("the first version publishes only once every part is stored", async () => {
    const prepared = prepareRound(pilotBook(), draft);
    const plan = await planUpload(prepared, pictures, pilotQuestions(prepared));
    firstManifest = plan.manifest;
    const { result, observations } = await measured(
      "shareFirstVersion",
      1,
      (client) => shareVersion(client, round.roundId, round.authorKey, plan),
    );
    expect(result).toEqual({ published: 1 });
    notes.firstVersion = {
      chapterBytes: plan.chapters.reduce(
        (sum, part) => sum + part.body.length,
        0,
      ),
      pictureBytes: plan.pictures.reduce(
        (sum, part) => sum + part.body.length,
        0,
      ),
      largestChapterBytes: Math.max(
        ...plan.chapters.map((part) => part.body.length),
      ),
      requests: observations.length,
    };
  }, 300_000);

  test("readers read the whole manuscript concurrently and answer every chapter", async () => {
    const client = target.client();
    const started = performance.now();
    const receipts = await runPool(
      round.tokens.map((token) => async () => {
        const opened = await openRound(client, token);
        const entries = await readAndRespond(
          client,
          token,
          opened,
          PILOT_BOOK.chapters,
        );
        return [...entries, await readAndRespondEnd(client, token, opened)];
      }),
      READERS,
    );
    const wallMs = performance.now() - started;
    const all = receipts.flat();
    expect(all.every((entry) => entry.state === "sent")).toBe(true);
    const observations = client.observations;
    const catchUp = target.client();
    const { feedback } = await syncFeedback(
      catchUp,
      round.roundId,
      round.authorKey,
    );
    expect(feedback).toHaveLength(
      READERS * ASSUMPTIONS.submissionsPerReaderPerVersion,
    );
    units.openRound = unitCost(by(observations, "open round"), READERS);
    units.readChapter = unitCost(
      by(observations, "read chapter"),
      READERS * PILOT_BOOK.chapters,
    );
    units.readPicture = unitCost(
      by(observations, "read picture"),
      READERS * PILOT_BOOK.pictures,
    );
    // Each response also costs its share of the author's download.
    units.submitFeedback = unitCost(
      [...by(observations, "submit feedback"), ...catchUp.observations],
      all.length,
    );
    notes.busySession = {
      concurrentReaders: READERS,
      requests: observations.length,
      wallMs: Math.round(wallMs),
      p50Ms: Math.round(
        percentile(
          observations.map((o) => o.ms),
          0.5,
        ),
      ),
      p95Ms: Math.round(
        percentile(
          observations.map((o) => o.ms),
          0.95,
        ),
      ),
      maxMs: Math.round(Math.max(...observations.map((o) => o.ms))),
      failures: observations.filter((o) => o.status >= 400).length,
    };
    notes.catchUp = {
      responses: feedback.length,
      ...unitCost(catchUp.observations),
    };
  }, 900_000);

  test("an idle synchronization costs one request", async () => {
    const { result } = await measured("authorSync", 1, (client) =>
      syncFeedback(
        client,
        round.roundId,
        round.authorKey,
        Number.MAX_SAFE_INTEGER,
      ),
    );
    expect(result.feedback).toEqual([]);
  });

  test("a revision uploads only changed chapters and no pictures", async () => {
    const prepared = prepareRound(revisedPilotBook(), draft);
    const plan = await planUpload(
      prepared,
      pictures,
      pilotQuestions(prepared),
      "Tightened five chapters.",
    );
    const { result } = await measured("shareRevision", 1, (client) =>
      shareVersion(client, round.roundId, round.authorKey, plan),
    );
    expect(result).toEqual({ published: 2 });
    expect(units.shareRevision?.kvWrites).toBe(0);
    const unchanged = new Set(firstManifest.chapters.map((c) => c.sha256));
    notes.revision = {
      changedChapters: plan.manifest.chapters.filter(
        (c) => !unchanged.has(c.sha256),
      ).length,
    };
  }, 300_000);

  test("a questionnaire-only change creates a version without new parts", async () => {
    const prepared = prepareRound(revisedPilotBook(), draft);
    const plan = await planUpload(
      prepared,
      pictures,
      pilotQuestions(prepared, true),
    );
    const { result } = await measured("shareQuestionnaire", 1, (client) =>
      shareVersion(client, round.roundId, round.authorKey, plan),
    );
    expect(result).toEqual({ published: 3 });
    const [token] = round.tokens;
    if (!token) throw new Error("No reader");
    const opened = await openRound(target.client(), token);
    expect(opened.version).toBe(3);
    expect(opened.manifest.questions.some((q) => q.id === "end-ending")).toBe(
      true,
    );
  }, 300_000);

  test("the complete round archives into a verified full backup and is removed", async () => {
    const closer = target.client();
    await closer.call("close round", "POST", `/rounds/${round.roundId}/close`, {
      credential: round.authorKey,
    });
    const { result: archive, observations } = await measured(
      "archiveRound",
      1,
      (client) =>
        retrieveRound(client, round.roundId, round.authorKey, draft.name),
    );
    const roundD1Bytes = d1Size(observations) - sizeBefore;
    const snapshot = pilotSnapshot(revisedPilotBook());
    const bookOnly = await encodeRoundBackup(snapshot, []);
    const backup = await encodeRoundBackup(snapshot, [archive]);
    const decoded = await decodeRoundBackup(backup);
    expect(decoded.damaged).toEqual([]);
    expect(decoded.rounds).toEqual([archive]);
    expect(decoded.snapshot.active).toEqual(snapshot.active);
    expect(archive.versions).toHaveLength(ASSUMPTIONS.versionsPerRound);

    const { observations: removal } = await measured(
      "removeRound",
      1,
      async (client) => {
        const removed = await client.call(
          "remove round",
          "DELETE",
          `/rounds/${round.roundId}`,
          { credential: round.authorKey },
        );
        expect(removed.status).toBe(200);
      },
    );
    const [token] = round.tokens;
    const after = await target
      .client()
      .call("open round", "GET", "/read/manifest", { credential: token });
    expect(after.status).toBe(404);

    const perRound = {
      d1Bytes: roundD1Bytes,
      kvBytes: units.shareFirstVersion?.kvBytesWritten ?? 0,
    };
    const roundIncrement = backup.length - bookOnly.length;
    notes.storagePerRound = perRound;
    notes.backup = {
      bookOnlyBytes: bookOnly.length,
      withRoundBytes: backup.length,
      roundIncrementBytes: roundIncrement,
      packageLimitBytes: APP_LIMITS.maxBytes,
      roundsThatFitWithThisBook: Math.floor(
        (APP_LIMITS.maxBytes - bookOnly.length) / roundIncrement,
      ),
      removalKvDeletes: removal.reduce(
        (sum, o) => sum + (o.usage?.kvDeletes ?? 0),
        0,
      ),
    };
  }, 600_000);

  afterAll(() => {
    const costs = units as Record<Unit, UnitCost>;
    const evidence = {
      target: target.kind,
      ranAt: new Date().toISOString(),
      node: process.version,
      freeTier: FREE_TIER_SOURCES,
      assumptions: ASSUMPTIONS,
      fixture: PILOT_BOOK,
      measured: { units, ...notes },
      projected: {
        days: scenarios().map((scenario) => ({
          ...scenario,
          ...projectDay(costs, scenario.counts),
        })),
        storage: projectStorage(
          notes.storagePerRound as { d1Bytes: number; kvBytes: number },
          storedRounds(),
        ),
      },
    };
    mkdirSync("docs/evidence", { recursive: true });
    writeFileSync(
      `docs/evidence/beta-pilot-${target.kind}.json`,
      `${JSON.stringify(evidence, null, 2)}\n`,
    );
  });
});

/** The end-of-selection questionnaire, sent through the reader's outbox. */
function readAndRespondEnd(
  client: PilotClient,
  token: string,
  opened: Awaited<ReturnType<typeof openRound>>,
) {
  return new FeedbackOutbox(
    new MemoryDraftStore(),
    sendWith(client, token),
  ).submit(endResponse(opened.version, opened.manifest));
}
