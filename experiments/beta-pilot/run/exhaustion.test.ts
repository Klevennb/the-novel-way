import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import {
  prepareRound,
  WHOLE_MANUSCRIPT,
} from "../../../src/features/beta-reading";
import {
  FeedbackOutbox,
  MemoryDraftStore,
  type OutboxEntry,
} from "../client/feedback-outbox";
import {
  runPool,
  shareVersion,
  type PilotClient,
} from "../client/pilot-client";
import { planUpload } from "../client/round-upload";
import {
  pilotBook,
  pilotPicture,
  pilotPictures,
  type BookShape,
} from "../fixtures/pilot-book";
import { newRound, startPilot, type PilotTarget } from "./harness";
import { chapterResponse, openRound, sendWith } from "./reader-session";

/**
 * The deliberate exhaustion drill against the deployment, in three phases on
 * a day nothing else needs the account:
 *
 * - PILOT_EXHAUST=1 publishes a round, then spends each daily allowance up to
 *   a bound and records what was accepted and how, if at all, it was refused.
 *   The platform enforces some allowances late, so no refusal is a finding,
 *   not a failure.
 * - PILOT_EXHAUSTED=1, once refusals have begun, checks that nothing private
 *   leaks, nothing partial publishes and feedback stays a saved draft.
 * - PILOT_RETRY=1, after 00:00 UTC, sends the saved drafts exactly once and
 *   checks the round still shows the version published before the drill.
 */
const remote = Boolean(process.env.PILOT_URL);
const burning = remote && process.env.PILOT_EXHAUST === "1";
const checking = remote && process.env.PILOT_EXHAUSTED === "1";
const retrying = remote && process.env.PILOT_RETRY === "1";
const STATE = fileURLToPath(new URL("../.pilot-state.json", import.meta.url));
const EVIDENCE = "docs/evidence/beta-pilot-exhaustion.json";
const SHAPE: BookShape = { words: 4000, chapters: 4, pictures: 2 };
const draft = { name: "Exhaustion drill", selection: WHOLE_MANUSCRIPT };
/** Text from the fixture book: no refused response may carry it. */
const MANUSCRIPT_TEXT = "lantern";

interface DrillState {
  roundId: string;
  authorKey: string;
  token: string;
  drafts: OutboxEntry[];
}

let target: PilotTarget;
const evidence: Record<string, unknown> = existsSync(EVIDENCE)
  ? (JSON.parse(readFileSync(EVIDENCE, "utf8")) as Record<string, unknown>)
  : {};
const readState = (): DrillState | undefined =>
  existsSync(STATE)
    ? (JSON.parse(readFileSync(STATE, "utf8")) as DrillState)
    : undefined;
const saveState = (state: DrillState) =>
  writeFileSync(STATE, `${JSON.stringify(state, null, 2)}\n`);

beforeAll(async () => {
  if (burning || checking || retrying) target = await startPilot();
}, 120_000);
afterAll(() => {
  if (burning || checking)
    writeFileSync(EVIDENCE, `${JSON.stringify(evidence, null, 2)}\n`);
});

/** Spend an allowance in batches until refused or the bound is reached. */
async function burn(
  client: PilotClient,
  kind: string,
  batch: number,
  maxCalls: number,
) {
  const startedAt = new Date().toISOString();
  let accepted = 0;
  for (let call = 0; call < maxCalls; call++) {
    const result = await client.call(
      `burn ${kind}`,
      "POST",
      `/pilot/burn/${kind}?n=${batch}`,
    );
    if (!result.ok)
      return {
        startedAt,
        accepted,
        refusal: { status: result.status, body: result.body },
      };
    accepted += batch;
  }
  return { startedAt, accepted, refusal: null };
}

/** Send pings until one is refused by the platform, or the bound is reached. */
async function burnRequests(client: PilotClient, bound: number) {
  const startedAt = new Date().toISOString();
  let sent = 0;
  while (sent < bound) {
    const results = await runPool(
      Array.from(
        { length: 500 },
        () => () => client.call("ping", "GET", "/pilot/ping"),
      ),
      50,
    );
    sent += results.length;
    const refused = results.find((result) => !result.ok);
    if (refused)
      return {
        startedAt,
        sent,
        refusal: { status: refused.status, body: refused.body },
      };
  }
  return { startedAt, sent, refusal: null };
}

describe.runIf(burning)("spending the Free plan's daily allowances", () => {
  test("a round is published before any allowance is spent", async () => {
    const client = target.client();
    const round = await newRound(client, draft.name, 1);
    const prepared = prepareRound(pilotBook(SHAPE), draft);
    const pictures = new Map(
      pilotPictures(SHAPE).map((p) => [
        p.assetId,
        { mediaType: p.mediaType, bytes: p.bytes },
      ]),
    );
    const plan = await planUpload(prepared, pictures, []);
    expect(
      await shareVersion(client, round.roundId, round.authorKey, plan),
    ).toEqual({ published: 1 });
    saveState({
      roundId: round.roundId,
      authorKey: round.authorKey,
      token: round.tokens[0] ?? "",
      drafts: [],
    });
  }, 300_000);

  test("each allowance is spent and its refusal, if any, recorded", async () => {
    const client = target.client();
    evidence.burn = {
      kvWrites: await burn(client, "kv-write", 500, 3),
      d1Writes: await burn(client, "d1-write", 50_000, 4),
      d1Reads: await burn(client, "d1-read", 10, 80),
      requests: await burnRequests(client, 120_000),
    };
  }, 3_600_000);
});

describe.runIf(checking)("while allowances are refused", () => {
  const state = readState();
  const token = state?.token ?? "unknown-credential";
  const refused: Record<string, boolean> = {};
  const outbox = new FeedbackOutbox(new MemoryDraftStore(), (s) =>
    sendWith(target.client(), token)(s),
  );
  const checks: Record<string, unknown> = { at: new Date().toISOString() };
  evidence.whileRefused = checks;

  test("each allowance is probed once", async () => {
    const client = target.client();
    const probes = {
      requests: await client.call("ping", "GET", "/pilot/ping"),
      kvWrites: await client.call("probe", "POST", "/pilot/burn/kv-write?n=1"),
      d1Writes: await client.call("probe", "POST", "/pilot/burn/d1-write?n=1"),
      d1Reads: await client.call("probe", "POST", "/pilot/burn/d1-read?n=1"),
    };
    checks.probes = Object.fromEntries(
      Object.entries(probes).map(([name, result]) => {
        refused[name] = !result.ok;
        return [name, { status: result.status, body: result.body }];
      }),
    );
    checks.roundFromBurnPhase = Boolean(state);
    expect(Object.values(refused)).toContain(true);
  });

  test("a refused read returns no content and nothing cacheable", async () => {
    const response = await target.fetcher(`${target.base}/read/manifest`, {
      headers: { authorization: `Pilot ${target.secret} ${token}` },
    });
    const body = await response.text();
    checks.readerRefusal = {
      status: response.status,
      cacheControl: response.headers.get("cache-control"),
      body,
    };
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(body).not.toContain(MANUSCRIPT_TEXT);
    // A refused D1 read fails only a query that finds rows: a real invitation
    // is refused at its lookup, an unknown one is simply not found.
    if (refused.d1Reads) expect(response.status).toBe(state ? 503 : 404);
  });

  test("a revision with a new picture cannot publish while refused", async () => {
    if (!state) return;
    const extra = pilotPicture(500);
    const prepared = prepareRound(pilotBook(SHAPE), draft);
    const pictures = new Map(
      [...pilotPictures(SHAPE), extra].map((p) => [
        p.assetId,
        { mediaType: p.mediaType, bytes: p.bytes },
      ]),
    );
    const plan = await planUpload(
      { ...prepared, assetIds: [...prepared.assetIds, extra.assetId] },
      pictures,
      [],
    );
    const outcome = await shareVersion(
      target.client(),
      state.roundId,
      state.authorKey,
      plan,
    );
    checks.refusedRevision = outcome;
    expect(outcome.published).toBeUndefined();
    expect(outcome.stopped?.status).toBe(503);
  }, 300_000);

  test("refused feedback stays an unsent draft with a retry path", async () => {
    const manifest = { questions: [] } as unknown as Parameters<
      typeof chapterResponse
    >[2];
    const entry = await outbox.submit(
      chapterResponse(1, "chapter-0", manifest),
    );
    checks.refusedFeedback = entry;
    expect(entry.state).toBe("unsent");
    if (!state || !(refused.d1Reads || refused.d1Writes || refused.requests))
      return;
    expect(entry).toMatchObject({ retryable: true });
    if (state) saveState({ ...state, drafts: [...state.drafts, entry] });
  });
});

describe.runIf(retrying)("after the allowances reset", () => {
  test("the round still shows the version published before the drill", async () => {
    const state = readState();
    if (!state) throw new Error("No round was saved by a burn phase.");
    expect((await openRound(target.client(), state.token)).version).toBe(1);
  });

  test("saved drafts send exactly once each", async () => {
    const state = readState();
    if (!state) throw new Error("No round was saved by a burn phase.");
    const store = new MemoryDraftStore();
    for (const entry of state.drafts) await store.save(entry);
    const retry = new FeedbackOutbox(
      store,
      sendWith(target.client(), state.token),
    );
    for (const entry of state.drafts) {
      const first = await retry.retry(entry.submission.clientId);
      expect(first).toMatchObject({ state: "sent" });
      const again = await sendWith(
        target.client(),
        state.token,
      )(entry.submission);
      expect(again).toEqual({
        receipt: (first as { receipt: unknown }).receipt,
      });
    }
  });
});
