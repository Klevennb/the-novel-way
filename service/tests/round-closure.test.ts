import { afterAll, beforeAll, describe, expect, test } from "vitest";
import type { BookBinding } from "../../src/features/beta-reading";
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

const roundUrl = (binding: BookBinding, roundId: string, rest = "") =>
  new URL(`v1/books/${binding.bookId}/rounds/${roundId}${rest}`, service.url);

/** A raw request, as something other than the app might send. */
function raw(
  url: URL,
  options: {
    method?: string;
    grant?: string;
    body?: BodyInit;
    type?: string;
  } = {},
) {
  const headers: Record<string, string> = {};
  if (options.grant) headers.authorization = `Bearer ${options.grant}`;
  if (options.type) headers["content-type"] = options.type;
  return fetch(url, {
    method: options.method ?? "GET",
    headers,
    body: options.body,
  });
}

const rows = (sql: string) => service.sql(sql) as Record<string, unknown>[];

describe("closing and discarding", () => {
  test("closing keeps the author's record and leaves other rounds open", async () => {
    const { author, book } = await sharedBook(service);
    const closing = await publishRequest("Closing");
    const staying = await publishRequest("Staying");
    await author.rounds.publish(book, closing);
    await author.rounds.publish(book, staying);
    const closed = await author.rounds.close(book, closing.roundId);
    expect(closed).toMatchObject({ ok: true, value: { state: "closed" } });
    const again = await author.rounds.close(book, closing.roundId);
    expect(again).toEqual(closed);
    const view = await author.access.view(book);
    const rounds =
      view.kind === "ready" && view.book.kind === "shared"
        ? view.book.book.rounds
        : [];
    expect(rounds.map((round) => [round.name, round.state])).toEqual([
      ["Closing", "closed"],
      ["Staying", "open"],
    ]);
    const copy = await author.rounds.copy(book, closing.roundId);
    expect(copy.ok && copy.value.round.chapters).toEqual(
      preparedRound().chapters,
    );
    expect(await author.rounds.discard(book, closing.roundId)).toEqual({
      ok: false,
      error: "round-published",
    });
  });

  test("closing a round that was never published is refused", async () => {
    const { author, book } = await sharedBook(service);
    const request = await publishRequest("Never published");
    author.network.failAfter = 1;
    await author.rounds.publish(book, request);
    author.network.failAfter = Number.POSITIVE_INFINITY;
    expect(await author.rounds.close(book, request.roundId)).toEqual({
      ok: false,
      error: "round-unpublished",
    });
  });

  test("closure racing publication leaves one consistent state", async () => {
    const { author, book } = await sharedBook(service);
    const request = await publishRequest("Racing");
    // The round and all five parts arrive; the publication is never sent.
    author.network.failAfter = 6;
    await author.rounds.publish(book, request);
    author.network.failAfter = Number.POSITIVE_INFINITY;
    const [published, closed] = await Promise.all([
      author.rounds.publish(book, request),
      author.rounds.close(book, request.roundId),
    ]);
    expect(published).toMatchObject({ ok: true });
    const final = await author.rounds.publish(book, request);
    if (closed.ok) {
      // Closing came second: the round was published, then closed for good.
      expect(closed.value).toMatchObject({ state: "closed" });
      expect(final).toMatchObject({ ok: true, value: { state: "closed" } });
    } else {
      // Closing came first and was refused: the round is simply open.
      expect(closed.error).toBe("round-unpublished");
      expect(final).toMatchObject({ ok: true, value: { state: "open" } });
    }
  });

  test("publishing again never reopens a closed round", async () => {
    const { author, book } = await sharedBook(service);
    const request = await publishRequest("Stays closed");
    author.network.lose = "/publication";
    await author.rounds.publish(book, request);
    await author.rounds.close(book, request.roundId);
    expect(await author.rounds.publish(book, request)).toMatchObject({
      ok: true,
      value: { state: "closed" },
    });
  });

  test("concurrent closures agree on one closing time", async () => {
    const { author, book } = await sharedBook(service);
    const request = await publishRequest("Closed twice");
    await author.rounds.publish(book, request);
    const answers = await Promise.all(
      Array.from({ length: 5 }, () =>
        author.rounds.close(book, request.roundId),
      ),
    );
    const times = new Set(
      answers.map((answer) => answer.ok && answer.value.closedAt),
    );
    expect(times.size).toBe(1);
  });

  test("an unfinished upload can be discarded, removing its parts", async () => {
    const { author, book, binding } = await sharedBook(service);
    const request = await publishRequest("Abandoned");
    // The round, its three chapters and one picture arrive.
    author.network.failAfter = 5;
    await author.rounds.publish(book, request);
    author.network.failAfter = Number.POSITIVE_INFINITY;
    const [picture] = request.plan.manifest.pictures;
    const stored = rows(
      `SELECT sha256 FROM round_parts WHERE round_id = '${request.roundId}' AND kind = 'picture'`,
    );
    expect(stored.length).toBeGreaterThan(0);
    expect(await author.rounds.discard(book, request.roundId)).toEqual({
      ok: true,
      value: undefined,
    });
    expect(await author.rounds.discard(book, request.roundId)).toEqual({
      ok: true,
      value: undefined,
    });
    for (const table of ["round_parts", "version_parts", "versions"])
      expect(
        rows(`SELECT 1 FROM ${table} WHERE round_id = '${request.roundId}'`),
      ).toEqual([]);
    const gone = await raw(
      roundUrl(binding, request.roundId, `/parts/${picture?.sha256}`),
      {
        grant: binding.grant,
      },
    );
    expect(gone.status).toBe(404);
    // The name is free again, and a fresh round publishes normally.
    expect(
      await author.rounds.publish(book, await publishRequest("Abandoned")),
    ).toMatchObject({ ok: true });
  });

  test("a round named for an unfinished upload does not block a published one", async () => {
    const { author, book } = await sharedBook(service);
    const stuck = await publishRequest("Shared name");
    author.network.failAfter = 1;
    await author.rounds.publish(book, stuck);
    author.network.failAfter = Number.POSITIVE_INFINITY;
    const fresh = await publishRequest("Shared name");
    expect(await author.rounds.publish(book, fresh)).toMatchObject({
      ok: true,
    });
    // The stuck one can no longer be published under the same name.
    expect(await author.rounds.publish(book, stuck)).toEqual({
      ok: false,
      error: "round-name-taken",
    });
  });

  test("a picture used by two rounds is stored separately for each", async () => {
    const { author, book, binding } = await sharedBook(service);
    const shared = preparedRound([
      chapter("c1", "Harbour", "Boats.", 0, HARBOUR_PICTURE),
    ]);
    const first = await publishRequest("One", shared);
    const second = await publishRequest("Two", shared);
    await author.rounds.publish(book, first);
    await author.rounds.publish(book, second);
    const doomed = await publishRequest("Three", shared);
    // Its chapter and picture arrive, but it is never published.
    author.network.failAfter = 3;
    await author.rounds.publish(book, doomed);
    author.network.failAfter = Number.POSITIVE_INFINITY;
    await author.rounds.discard(book, doomed.roundId);
    const [picture] = first.plan.manifest.pictures;
    for (const request of [first, second]) {
      const read = await raw(
        roundUrl(binding, request.roundId, `/parts/${picture?.sha256}`),
        { grant: binding.grant },
      );
      expect(read.status).toBe(200);
    }
  });
});
