import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, expect, test } from "vitest";
import { personalReadingService } from "../../src/platform/browser/sharing-client";
import { publishRequest } from "./round-fixtures";
import { startService, type ServiceUnderTest } from "./service-harness";
import { sharedBook } from "./sharing-browser";

let service: ServiceUnderTest;
beforeAll(async () => {
  service = await startService();
});
afterAll(() => service?.dispose());

const secret = () => randomBytes(32).toString("base64url");
const reading = (credential: string) =>
  personalReadingService(service.url, credential);

async function request(
  path: string,
  token: string,
  method = "GET",
  data?: unknown,
) {
  const response = await fetch(new URL(`v1/${path}`, service.url), {
    method,
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(data),
  });
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  return { status: response.status, body: (await response.json()) as unknown };
}
const inspect = (link: string) => request("general", link);
const join = (link: string, credential: string, displayName = "") =>
  request("general", link, "POST", { credential, displayName });

async function published() {
  const { author, book, binding } = await sharedBook(service);
  const round = await publishRequest("First readers");
  const { roundId } = round;
  const result = await author.rounds.publish(book, round);
  if (!result.ok) throw new Error(result.error);
  const path = `books/${binding.bookId}/rounds/${roundId}/general`;
  const configure = (data: unknown) =>
    request(path, binding.grant, "PUT", data);
  return { author, book, binding, round, roundId, configure, path };
}

test("pause and replacement preserve admitted readers and leave other rounds and personal invitations alone", async () => {
  const { author, book, roundId, configure, path } = await published();
  const other = await published();
  const old = secret(),
    next = secret(),
    admitted = secret(),
    unrelated = secret();
  const settings = { revision: 0, limit: 2, paused: false, credential: old };
  expect(
    (await request(path, other.binding.grant, "PUT", settings)).status,
  ).toBe(401);
  expect((await configure({ ...settings, limit: 0 })).status).toBe(400);
  expect((await configure(settings)).status).toBe(200);
  expect(
    (await other.configure({ ...settings, credential: unrelated })).status,
  ).toBe(200);
  expect((await join(old, admitted)).status).toBe(201);
  expect(
    (await configure({ revision: 1, limit: 2, paused: true })).status,
  ).toBe(200);
  expect((await inspect(old)).body).toEqual({ roundId, state: "paused" });
  expect((await join(old, secret())).body).toEqual({ error: "link-paused" });
  expect((await join(old, admitted)).status).toBe(200);
  const personal = {
    readerId: crypto.randomUUID(),
    name: "Lee",
    credential: secret(),
  };
  expect((await author.rounds.invite(book, roundId, personal)).ok).toBe(true);
  expect(
    (await configure({ ...settings, revision: 2, credential: next })).body,
  ).toEqual({
    revision: 3,
    limit: 2,
    admitted: 1,
    paused: false,
  });
  expect(
    (await configure({ revision: 2, limit: 4, paused: true })).body,
  ).toEqual({ error: "round-changed" });
  expect((await inspect(old)).body).toEqual({ roundId, state: "replaced" });
  expect((await join(old, secret())).body).toEqual({ error: "link-replaced" });
  for (const link of [old, next])
    expect((await join(link, admitted)).status).toBe(200);
  expect((await join(next, secret())).status).toBe(201);
  expect((await inspect(next)).body).toEqual({ roundId, state: "full" });
  expect((await join(unrelated, secret())).status).toBe(201);
  expect((await reading(personal.credential).open()).ok).toBe(true);
  expect((await reading(admitted).open()).ok).toBe(true);
  await author.rounds.close(book, roundId);
  for (const result of [
    await inspect(next),
    await join(next, secret()),
    await join(old, admitted),
    await configure({ revision: 3, limit: 5, paused: false }),
  ])
    expect(result.body).toEqual({ error: "round-closed" });
  expect((await inspect(unrelated)).body).toEqual({
    roundId: other.roundId,
    state: "open",
  });
});

test("a lost answer is recoverable and a deadline stops new admissions and returning readers", async () => {
  const { author, book, roundId, configure } = await published();
  const link = secret();
  const change = { revision: 0, limit: 1, paused: false, credential: link };
  author.network.lose = "/general";
  expect(await author.rounds.general(book, roundId, change)).toEqual({
    ok: false,
    error: "unavailable",
  });
  expect(await author.rounds.general(book, roundId, change)).toEqual({
    ok: true,
    value: { revision: 1, limit: 1, admitted: 0, paused: false },
  });
  expect((await join(link, link)).status).toBe(400);
  expect((await join(link, secret(), "x".repeat(121))).status).toBe(400);
  expect((await inspect(secret())).body).toEqual({ error: "no-access" });
  const reader = secret();
  expect((await join(link, reader)).status).toBe(201);
  expect(
    (await configure({ revision: 1, limit: 3, paused: false })).body,
  ).toEqual({ revision: 2, admitted: 1, limit: 3, paused: false });
  const closesAt = "2034-03-01T00:00:00.000Z";
  await service.setClock("2034-02-28T23:59:59.999Z");
  try {
    expect(
      (
        await author.rounds.changeDeadline(book, roundId, {
          current: null,
          closesAt,
        })
      ).ok,
    ).toBe(true);
    expect((await inspect(link)).body).toEqual({ roundId, state: "open" });
    await service.setClock(closesAt);
    for (const result of [
      await inspect(link),
      await join(link, secret()),
      await join(link, reader),
    ])
      expect(result.body).toEqual({ error: "round-closed" });
    expect(await reading(reader).open()).toEqual({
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
    expect((await reading(reader).open()).ok).toBe(true);
    expect((await join(link, secret())).status).toBe(201);
    expect(
      (await configure({ revision: 2, limit: 1, paused: false })).status,
    ).toBe(409);
    expect(await author.access.view(book)).toMatchObject({
      book: {
        book: {
          rounds: [
            { general: { revision: 2, admitted: 2, limit: 3, paused: false } },
          ],
        },
      },
    });
  } finally {
    await service.setClock(null);
  }
});

test("the last place has one winner, including retries and multiple tabs of the same reader", async () => {
  const { configure, roundId } = await published();
  const link = secret();
  await configure({ revision: 0, limit: 2, paused: false, credential: link });
  const first = secret();
  const tabs = await Promise.all(
    Array.from({ length: 5 }, () => join(link, first)),
  );
  expect(tabs.map((x) => x.status).sort()).toEqual([200, 200, 200, 200, 201]);
  const arrivals = Array.from({ length: 10 }, secret);
  const answers = await Promise.all(
    arrivals.map((key) => join(link, key, "Lee")),
  );
  expect(answers.filter((x) => x.status === 201)).toHaveLength(1);
  expect(answers.filter((x) => x.status === 409)).toEqual(
    Array(9).fill({ status: 409, body: { error: "link-full" } }),
  );
  for (const [index, key] of arrivals.entries()) {
    const access = await reading(key).open();
    expect(access.ok).toBe(answers[index]?.status === 201);
  }
  expect(await join(link, first, "Someone else")).toEqual({
    status: 200,
    body: { roundId },
  });
  expect(await reading(first).open()).toMatchObject({
    ok: true,
    value: { name: "Reader 1" },
  });
});

test("a general link admits independent readers without exposing the author's grant, copy or other readers", async () => {
  const { author, book, roundId, configure, round } = await published();
  const personal = {
    readerId: crypto.randomUUID(),
    name: "Private",
    credential: secret(),
  };
  await author.rounds.invite(book, roundId, personal);
  const link = secret();
  const change = { revision: 0, limit: 3, paused: false, credential: link };
  const settings = { revision: 1, limit: 3, paused: false, admitted: 0 };
  for (let attempt = 0; attempt < 2; attempt++)
    expect(await configure(change)).toEqual({ status: 200, body: settings });
  expect(await inspect(link)).toEqual({
    status: 200,
    body: { roundId, state: "open" },
  });
  expect(await reading(link).open()).toEqual({ ok: false, error: "no-access" });
  const people = [secret(), secret(), secret()];
  const ids = new Set<string>();
  for (const [index, credential] of people.entries()) {
    const display = index === 0 ? "" : "Lee";
    expect(await join(link, credential, display)).toEqual({
      status: 201,
      body: { roundId },
    });
    const opened = await reading(credential).open();
    if (!opened.ok) throw new Error(opened.error);
    ids.add(opened.value.readerId);
    expect(opened.value).toMatchObject({
      roundId,
      name: display || "Reader 1",
      pseudonym: `Reader ${index + 1}`,
      manifest: round.plan.manifest,
    });
  }
  expect(ids.size).toBe(3);
  expect(await inspect(link)).toEqual({
    status: 200,
    body: { roundId, state: "full" },
  });
  expect(await reading(personal.credential).open()).toMatchObject({
    ok: true,
    value: { name: "Private" },
  });
  expect(await author.access.view(book)).toMatchObject({
    book: {
      book: {
        rounds: [{ readers: 4, general: { ...settings, admitted: 3 } }],
      },
    },
  });
});
