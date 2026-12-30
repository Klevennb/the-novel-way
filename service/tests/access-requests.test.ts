import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, expect, test } from "vitest";
import {
  generalInvitationService,
  personalReadingService,
} from "../../src/platform/browser/sharing-client";
import { publishRequest } from "./round-fixtures";
import { startService, type ServiceUnderTest } from "./service-harness";
import { sharedBook } from "./sharing-browser";

let service: ServiceUnderTest;
beforeAll(async () => {
  service = await startService();
});
afterAll(() => service?.dispose());
const secret = () => randomBytes(32).toString("base64url");
const details = { name: "Lee", introduction: "I read mysteries." };

async function setup(limit = 1) {
  const { author, book, binding } = await sharedBook(service);
  const round = await publishRequest("Spring");
  const { roundId } = round;
  const published = await author.rounds.publish(book, round);
  if (!published.ok) throw new Error(published.error);
  const link = secret();
  const settings = {
    revision: 0,
    paused: false,
    approval: true,
    limit,
    credential: link,
  };
  const configured = await author.rounds.general(book, roundId, settings);
  expect(configured).toMatchObject({
    ok: true,
    value: { approval: true, admitted: 0 },
  });
  const invitation = generalInvitationService(service.url, link);
  const requests = async () => {
    const result = await author.rounds.requests(book, roundId);
    if (!result.ok) throw new Error(result.error);
    return result.value;
  };
  const decide = (requestId: string, decision: "approved" | "declined") =>
    author.rounds.decide(book, roundId, { requestId, decision });
  return {
    author,
    book,
    binding,
    round,
    roundId,
    link,
    invitation,
    requests,
    decide,
  };
}

async function noReading(
  credential: string,
  round: Awaited<ReturnType<typeof publishRequest>>,
) {
  const reader = personalReadingService(service.url, credential);
  const refused = { ok: false, error: "no-access" };
  expect(await reader.open()).toEqual(refused);
  for (const hash of round.plan.parts.keys())
    expect(await reader.part(hash)).toEqual(refused);
}

test("a manual link accepts one private request per browser and only an approval opens the copy", async () => {
  const { author, book, roundId, round, invitation, requests, decide } =
    await setup();
  const key = secret();
  expect(await invitation.inspect()).toEqual({
    ok: true,
    value: { roundId, state: "open", approval: true },
  });
  expect(await invitation.join(key, "Lee")).toEqual({
    ok: false,
    error: "link-changed",
  });
  expect(await requests()).toEqual([]);
  const pending = { ok: true, value: { roundId, status: "pending" } };
  for (const result of await Promise.all([
    invitation.apply(key, details),
    invitation.apply(key, details),
  ]))
    expect(result).toEqual(pending);
  expect(await invitation.status(key)).toEqual(pending);
  await noReading(key, round);
  const queue = await requests();
  expect(queue).toEqual([
    {
      ...details,
      requestId: expect.any(String),
      requestedAt: expect.any(String),
    },
  ]);
  const [request] = queue;
  if (!request) throw new Error("Missing request");
  // A personal invitation can already have the same ID as this request.
  const personal = {
    readerId: request.requestId,
    name: "Personal",
    credential: secret(),
  };
  expect((await author.rounds.invite(book, roundId, personal)).ok).toBe(true);
  expect(await decide(request.requestId, "approved")).toEqual({
    ok: true,
    value: undefined,
  });
  expect(await requests()).toEqual([]);
  expect(await invitation.status(key)).toEqual({
    ok: true,
    value: { roundId, status: "approved" },
  });
  expect(await invitation.reading(key).open()).toMatchObject({
    ok: true,
    value: {
      readerId: expect.not.stringMatching(request.requestId),
      name: "Lee",
      pseudonym: "Reader 1",
      approved: true,
      manifest: round.plan.manifest,
    },
  });
});

test("other authors, invitations and other rounds cannot inspect or decide requests", async () => {
  const {
    author,
    book,
    binding,
    round,
    roundId,
    link,
    invitation,
    requests,
    decide,
  } = await setup();
  const other = await sharedBook(service);
  const key = secret();
  expect(await invitation.apply(key, { name: " ", introduction: "" })).toEqual({
    ok: false,
    error: "invalid-request",
  });
  expect(await invitation.apply(link, details)).toEqual({
    ok: false,
    error: "invalid-request",
  });
  expect(await invitation.apply(key, details)).toMatchObject({ ok: true });
  expect(
    await invitation.apply(key, { ...details, name: "Another name" }),
  ).toEqual({ ok: false, error: "request-changed" });
  const [one] = await requests();
  if (!one) throw new Error("Missing request");
  const url = new URL(
    `v1/books/${binding.bookId}/rounds/${roundId}/requests`,
    service.url,
  );
  const decision = { requestId: one.requestId, decision: "approved" as const };
  for (const credential of [other.binding.grant, key, link]) {
    for (const method of ["GET", "PUT"]) {
      const response = await fetch(url, {
        method,
        headers: { authorization: "Bearer " + credential },
        body: method === "PUT" ? JSON.stringify(decision) : undefined,
      });
      expect(response.status).toBe(401);
      expect(await response.json()).toEqual({ error: "no-access" });
    }
  }
  const another = await publishRequest("Autumn");
  expect((await author.rounds.publish(book, another)).ok).toBe(true);
  expect(await author.rounds.requests(book, another.roundId)).toEqual({
    ok: true,
    value: [],
  });
  expect(await author.rounds.decide(book, another.roundId, decision)).toEqual({
    ok: false,
    error: "not-found",
  });
  expect(await invitation.status(secret())).toEqual({
    ok: false,
    error: "no-access",
  });
  expect(await decide(one.requestId, "declined")).toEqual({
    ok: true,
    value: undefined,
  });
  expect(await decide(one.requestId, "approved")).toEqual({
    ok: false,
    error: "request-changed",
  });
  expect(await invitation.apply(key, details)).toEqual({
    ok: true,
    value: { roundId, status: "declined" },
  });
  expect(await requests()).toEqual([]);
  await noReading(key, round);
});

test("two approvals for the last place have one winner and a lost decision can be retried", async () => {
  const { invitation, requests, decide, author, book, roundId } = await setup();
  const keys = [secret(), secret()];
  for (const key of keys)
    expect((await invitation.apply(key, details)).ok).toBe(true);
  const list = await requests();
  expect(list).toHaveLength(2);
  const results = await Promise.all(
    list.map((r) => decide(r.requestId, "approved")),
  );
  expect(results.filter((answer) => answer.ok)).toHaveLength(1);
  expect(results).toContainEqual({ ok: false, error: "link-full" });
  const winner = list.find((_, i) => results[i]?.ok);
  const [waiting] = await requests();
  if (!winner || !waiting) throw new Error("Expected one approval");
  expect((await decide(winner.requestId, "approved")).ok).toBe(true);
  expect(await decide(winner.requestId, "declined")).toEqual({
    ok: false,
    error: "request-changed",
  });
  const people = await Promise.all(
    keys.map((key) => invitation.reading(key).open()),
  );
  expect(people.filter((person) => person.ok)).toHaveLength(1);
  expect(
    (
      await author.rounds.general(book, roundId, {
        revision: 1,
        limit: 2,
        paused: false,
        approval: true,
      })
    ).ok,
  ).toBe(true);
  author.network.lose = "/requests";
  expect(await decide(waiting.requestId, "approved")).toEqual({
    ok: false,
    error: "unavailable",
  });
  expect((await decide(waiting.requestId, "approved")).ok).toBe(true);
  expect(await requests()).toEqual([]);
  expect(await author.access.view(book)).toMatchObject({
    book: { book: { rounds: [{ readers: 2, general: { admitted: 2 } }] } },
  });
});

test("changing entry methods never admits existing applicants or sends a stale application", async () => {
  const { author, book, roundId, invitation, requests, decide } =
    await setup(3);
  const key = secret();
  await invitation.apply(key, details);
  const settings = { revision: 1, limit: 3, paused: false };
  expect(await author.rounds.general(book, roundId, settings)).toEqual({
    ok: false,
    error: "round-changed",
  });
  expect(
    (
      await author.rounds.general(book, roundId, {
        ...settings,
        approval: false,
      })
    ).ok,
  ).toBe(true);
  const fresh = secret();
  expect(await invitation.apply(fresh, details)).toEqual({
    ok: false,
    error: "link-changed",
  });
  expect((await invitation.join(fresh, "Lee")).ok).toBe(true);
  expect(await invitation.join(key, "Lee")).toEqual({
    ok: false,
    error: "request-changed",
  });
  const [pending] = await requests();
  if (!pending) throw new Error("Missing request");
  expect((await decide(pending.requestId, "declined")).ok).toBe(true);
  expect(await invitation.join(key, "Lee")).toEqual({
    ok: false,
    error: "request-changed",
  });
  expect(await invitation.status(key)).toMatchObject({
    value: { status: "declined" },
  });
});

test("closure and deadlines block approval, and racing opposite decisions cannot reverse each other", async () => {
  const { invitation, requests, decide, author, book, roundId } = await setup();
  const key = secret();
  await invitation.apply(key, details);
  const [one] = await requests();
  if (!one) throw new Error("Missing request");
  const closesAt = "2035-05-01T00:00:00.000Z";
  await service.setClock("2035-04-30T23:59:59.999Z");
  try {
    expect(
      (
        await author.rounds.changeDeadline(book, roundId, {
          current: null,
          closesAt,
        })
      ).ok,
    ).toBe(true);
    await service.setClock(closesAt);
    expect(await decide(one.requestId, "approved")).toEqual({
      ok: false,
      error: "round-closed",
    });
    expect(await invitation.status(key)).toEqual({
      ok: false,
      error: "round-closed",
    });
    expect(
      (
        await author.rounds.reopen(book, roundId, {
          closedAt: closesAt,
          closesAt: null,
        })
      ).ok,
    ).toBe(true);
    expect(await requests()).toEqual([one]);
    const [approved, declined] = await Promise.all([
      decide(one.requestId, "approved"),
      decide(one.requestId, "declined"),
    ]);
    expect(approved.ok).not.toBe(declined.ok);
    expect((await invitation.reading(key).open()).ok).toBe(approved.ok);
    expect(await invitation.status(key)).toMatchObject({
      value: { status: approved.ok ? "approved" : "declined" },
    });
  } finally {
    await service.setClock(null);
  }
});
