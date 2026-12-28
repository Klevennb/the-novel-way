import { randomBytes } from "node:crypto";
import { afterAll, afterEach, beforeAll, expect, test } from "vitest";
import type { SharedRound } from "../../src/features/beta-reading";
import {
  chapter,
  HARBOUR_PICTURE,
  preparedRound,
  publishRequest,
} from "./round-fixtures";
import { startService, type ServiceUnderTest } from "./service-harness";
import { sharedBook } from "./sharing-browser";

let service: ServiceUnderTest;
beforeAll(async () => {
  service = await startService();
});
afterEach(() => service.setClock(null));
afterAll(() => service?.dispose());

const HOUR_MS = 3_600_000;
const START = Date.parse("2030-03-01T12:00:00.000Z");
const at = (hours: number, ms = 0) =>
  new Date(START + hours * HOUR_MS + ms).toISOString();

/** A book with one published round, its first deadline `closesAt`, and a reader. */
async function scheduledRound(closesAt: string | null) {
  await service.setClock(at(0));
  const shared = await sharedBook(service);
  const request = await publishRequest(
    "Spring",
    preparedRound([chapter("c1", "Pier", "Selected text", 0, HARBOUR_PICTURE)]),
    undefined,
    closesAt,
  );
  const published = await shared.author.rounds.publish(shared.book, request);
  expect(published).toMatchObject({ ok: true, value: { closesAt } });
  const reader = {
    readerId: crypto.randomUUID(),
    name: "Rowan",
    credential: randomBytes(32).toString("base64url"),
  };
  const invited = await shared.author.rounds.invite(
    shared.book,
    request.roundId,
    reader,
  );
  expect(invited.ok).toBe(true);
  return { ...shared, request, reader: reader.credential };
}

function asReader(path: string, secret: string) {
  return fetch(new URL(`v1/${path}`, service.url), {
    headers: { authorization: `Bearer ${secret}` },
  });
}
/** What every reader request gets: 200, or the refusal's code. */
async function readerAnswers(secret: string, parts: Iterable<string>) {
  const answers = [];
  for (const path of [
    "reading",
    ...[...parts].map((p) => `reading/parts/${p}`),
  ]) {
    const response = await asReader(path, secret);
    answers.push(
      response.ok ? 200 : ((await response.json()) as { error: string }).error,
    );
  }
  return answers;
}
const stored = (roundId: string) =>
  service.sql(
    `SELECT state, closed_at, closes_at, reopened_at FROM rounds WHERE id = '${roundId}'`,
  )[0];

test("the service clock closes a round at its deadline, for every reader request", async () => {
  const deadline = at(24);
  const { author, book, request, reader } = await scheduledRound(deadline);
  const parts = request.plan.parts.keys();
  const partList = [...parts];

  await service.setClock(at(24, -1));
  expect(await readerAnswers(reader, partList)).toEqual([200, 200, 200]);
  const before = await author.rounds.invite(book, request.roundId, {
    readerId: crypto.randomUUID(),
    name: "Ash",
    credential: randomBytes(32).toString("base64url"),
  });
  expect(before.ok).toBe(true);

  for (const moment of [deadline, at(25)]) {
    await service.setClock(moment);
    expect(await readerAnswers(reader, partList)).toEqual(
      partList.map(() => "round-closed").concat("round-closed"),
    );
    const late = await author.rounds.invite(book, request.roundId, {
      readerId: crypto.randomUUID(),
      name: "Late",
      credential: randomBytes(32).toString("base64url"),
    });
    expect(late).toEqual({ ok: false, error: "round-closed" });
  }

  // Closing by hand afterwards changes nothing: it closed at its deadline.
  const closed = await author.rounds.close(book, request.roundId);
  expect(closed).toMatchObject({
    ok: true,
    value: { state: "closed", closedAt: deadline, closesAt: deadline },
  });
  const extended = await author.rounds.changeDeadline(book, request.roundId, {
    closesAt: at(48),
    current: deadline,
  });
  expect(extended).toEqual({ ok: false, error: "round-closed" });
  expect(stored(request.roundId)).toEqual({
    state: "open",
    closed_at: null,
    closes_at: deadline,
    reopened_at: null,
  });
});

test("extending, removing and reopening keep invitations, the copy and the history", async () => {
  const { author, book, request, reader } = await scheduledRound(at(24));
  const parts = [...request.plan.parts.keys()];
  const extended = await author.rounds.changeDeadline(book, request.roundId, {
    closesAt: at(48),
    current: at(24),
  });
  expect(extended).toMatchObject({ ok: true, value: { closesAt: at(48) } });
  // A retry after a lost answer finds its change made.
  expect(
    await author.rounds.changeDeadline(book, request.roundId, {
      closesAt: at(48),
      current: at(24),
    }),
  ).toEqual(extended);
  await service.setClock(at(30));
  expect(await readerAnswers(reader, parts)).toEqual([200, 200, 200]);

  // Expired, then reopened with no deadline: the same link reads again.
  await service.setClock(at(50));
  expect(await readerAnswers(reader, parts)).toContain("round-closed");
  const reopened = await author.rounds.reopen(book, request.roundId, {
    closesAt: null,
    closedAt: at(48),
  });
  expect(reopened).toMatchObject({
    ok: true,
    value: {
      state: "open",
      closedAt: null,
      closesAt: null,
      reopenedAt: at(50),
      readers: 1,
      publishedAt: at(0),
    },
  });
  expect(await readerAnswers(reader, parts)).toEqual([200, 200, 200]);
  const reading = await (await asReader("reading", reader)).json();
  expect(reading).toMatchObject({ closesAt: null, version: 1 });

  // Closed by hand, then reopened with a new deadline.
  const closed = await author.rounds.close(book, request.roundId);
  expect(closed).toMatchObject({ ok: true, value: { closedAt: at(50) } });
  const again = await author.rounds.reopen(book, request.roundId, {
    closesAt: at(72),
    closedAt: at(50),
  });
  expect(again).toMatchObject({ ok: true, value: { closesAt: at(72) } });
  expect(await (await asReader("reading", reader)).json()).toMatchObject({
    closesAt: at(72),
  });
  // Publishing again with the confirmed request finishes nothing new.
  expect(await author.rounds.publish(book, request)).toMatchObject({
    ok: true,
    value: { id: request.roundId, closesAt: at(72) },
  });
});

test("a deadline must be in the future, and a refused change keeps the prior state", async () => {
  await service.setClock(at(0));
  const { author, book } = await sharedBook(service);
  const late = await publishRequest("Late", undefined, undefined, at(0));
  expect(await author.rounds.publish(book, late)).toEqual({
    ok: false,
    error: "deadline-passed",
  });
  expect(
    service.sql(`SELECT id FROM rounds WHERE id = '${late.roundId}'`),
  ).toEqual([]);

  const shared = await scheduledRound(at(24));
  const id = shared.request.roundId;
  const before = stored(id);
  for (const change of [
    { closesAt: at(-1), current: at(24) },
    { closesAt: at(0), current: at(24) },
  ])
    expect(
      await shared.author.rounds.changeDeadline(shared.book, id, change),
    ).toEqual({ ok: false, error: "deadline-passed" });
  // A tab that saw another deadline cannot overwrite the one in force.
  expect(
    await shared.author.rounds.changeDeadline(shared.book, id, {
      closesAt: at(36),
      current: null,
    }),
  ).toEqual({ ok: false, error: "round-changed" });
  expect(stored(id)).toEqual(before);
  await shared.author.rounds.close(shared.book, id);
  const closedState = stored(id);
  for (const [request, error] of [
    [{ closesAt: at(-1), closedAt: at(0) }, "deadline-passed"],
    [{ closesAt: null, closedAt: at(-5) }, "round-changed"],
  ] as const)
    expect(await shared.author.rounds.reopen(shared.book, id, request)).toEqual(
      {
        ok: false,
        error,
      },
    );
  expect(stored(id)).toEqual(closedState);
});

test("competing close, extend and reopen requests settle on one consistent state", async () => {
  const { author, book, request } = await scheduledRound(at(24));
  const id = request.roundId;
  const [closed, extended] = await Promise.all([
    author.rounds.close(book, id),
    author.rounds.changeDeadline(book, id, {
      closesAt: at(48),
      current: at(24),
    }),
  ]);
  expect(closed).toMatchObject({ ok: true, value: { state: "closed" } });
  const view = await author.access.view(book);
  const round = (
    view.kind === "ready" && view.book.kind === "shared"
      ? view.book.book.rounds
      : []
  ).find((entry: SharedRound) => entry.id === id);
  expect(round?.state).toBe("closed");
  // The extension either landed before the closure or was refused after it.
  if (extended.ok) expect(round?.closesAt).toBe(at(48));
  else expect(extended).toEqual({ ok: false, error: "round-closed" });

  const closedAt = round?.closedAt ?? "";
  const answers = await Promise.all([
    author.rounds.reopen(book, id, { closesAt: at(60), closedAt }),
    author.rounds.reopen(book, id, { closesAt: at(90), closedAt }),
  ]);
  const opened = answers.filter((answer) => answer.ok);
  expect(opened).toHaveLength(1);
  expect(answers.filter((answer) => !answer.ok)).toEqual([
    { ok: false, error: "round-changed" },
  ]);
  const winner = opened[0]?.ok ? opened[0].value.closesAt : undefined;
  expect(stored(id)).toMatchObject({ state: "open", closes_at: winner });
});
