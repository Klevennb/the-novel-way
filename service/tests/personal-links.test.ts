import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, expect, test } from "vitest";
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
afterAll(() => service?.dispose());

const invitation = () => ({
  readerId: crypto.randomUUID(),
  name: "  Rowan  ",
  credential: randomBytes(32).toString("base64url"),
});
function request(path: string, secret: string, body?: unknown) {
  return fetch(new URL(`v1/${path}`, service.url), {
    method: body ? "POST" : "GET",
    headers: {
      authorization: `Bearer ${secret}`,
      "content-type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
}

test("a named invitation can be retried and opens only its published version with the same identity", async () => {
  const { author, book, binding } = await sharedBook(service);
  const round = await publishRequest("First readers");
  await author.rounds.publish(book, round);
  const path = `books/${binding.bookId}/rounds/${round.roundId}/readers`;
  const invite = invitation();
  for (const status of [201, 200]) {
    const created = await request(path, binding.grant, invite);
    expect(created.status).toBe(status);
    expect(await created.json()).toEqual({
      readerId: invite.readerId,
      name: "Rowan",
    });
  }
  for (let visit = 0; visit < 2; visit++) {
    const opened = await request("reading", invite.credential);
    expect(opened.headers.get("cache-control")).toBe("private, no-store");
    expect(await opened.json()).toEqual({
      readerId: invite.readerId,
      name: "Rowan",
      roundId: round.roundId,
      roundName: "First readers",
      version: 1,
      closesAt: null,
      manifest: round.plan.manifest,
    });
  }
  const summary = await request(`books/${binding.bookId}`, binding.grant);
  expect(await summary.json()).toMatchObject({ rounds: [{ readers: 1 }] });
  expect(JSON.stringify(service.sql("SELECT * FROM readers"))).not.toContain(
    invite.credential,
  );
});

test("the service checks version membership and closure for every chapter and picture", async () => {
  const { author, book, binding } = await sharedBook(service);
  const first = await publishRequest(
    "Selected",
    preparedRound([chapter("c1", "Pier", "Selected text", 0, HARBOUR_PICTURE)]),
  );
  const other = await publishRequest("Other");
  for (const round of [first, other]) await author.rounds.publish(book, round);
  const base = `books/${binding.bookId}/rounds/${first.roundId}`;
  const path = `${base}/readers`;
  const invite = invitation();
  const token = invite.credential;
  expect((await request(path, binding.grant, invite)).status).toBe(201);
  const partPath = (hash: string) => `reading/parts/${hash}`;
  for (const [hash, part] of first.plan.parts) {
    const response = await request(partPath(hash), token);
    expect(response.headers.get("content-disposition")).toBe("attachment");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(part.body);
    expect(
      await (await request(partPath(hash), invitation().credential)).json(),
    ).toEqual({ error: "no-access" });
  }
  for (const hash of other.plan.parts.keys()) {
    if (first.plan.parts.has(hash)) continue;
    expect(await (await request(partPath(hash), token)).json()).toEqual({
      error: "not-found",
    });
  }
  for (const route of [
    base,
    `books/${binding.bookId}`,
    "installation",
    `${base}/parts/${first.plan.manifest.pictures[0]?.sha256}`,
  ])
    expect((await request(route, token)).status).toBe(401);
  expect((await request(path, token, invitation())).status).toBe(401);
  await author.rounds.close(book, first.roundId);
  for (const route of [
    "reading",
    ...Array.from(first.plan.parts.keys(), partPath),
  ]) {
    const closed = await request(route, token);
    expect(await closed.json()).toEqual({ error: "round-closed" });
    const unknown = await request(route, invitation().credential);
    expect(await unknown.json()).toEqual({ error: "no-access" });
  }
  expect(
    await (await request(path, binding.grant, invitation())).json(),
  ).toEqual({ error: "round-closed" });
});

test("invitations require the right book, an open round, a name and a fresh identity", async () => {
  const { author, book, binding } = await sharedBook(service);
  const other = await sharedBook(service);
  const round = await publishRequest("Access");
  author.network.failAfter = 1;
  await author.rounds.publish(book, round);
  author.network.failAfter = Infinity;
  const path = `books/${binding.bookId}/rounds/${round.roundId}/readers`;
  const invite = invitation();
  expect((await request(path, binding.grant, invite)).status).toBe(409);
  await author.rounds.publish(book, round);
  expect((await request(path, other.binding.grant, invite)).status).toBe(401);
  expect(
    (
      await request(
        path.replace(binding.bookId, other.binding.bookId),
        other.binding.grant,
        invite,
      )
    ).status,
  ).toBe(404);
  for (const name of ["   ", "x".repeat(121)])
    expect(
      (await request(path, binding.grant, { ...invite, name })).status,
    ).toBe(400);
  expect((await request(path, binding.grant, invite)).status).toBe(201);
  for (const change of [
    { name: "Different" },
    { readerId: crypto.randomUUID() },
    { credential: invitation().credential },
  ])
    expect(
      (await request(path, binding.grant, { ...invite, ...change })).status,
    ).toBe(400);
});
